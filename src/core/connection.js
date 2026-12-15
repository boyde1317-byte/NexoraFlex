import { resolveWaVersion } from './waVersion.js';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  makeCacheableSignalKeyStore,
  fetchLatestBaileysVersion,
  Browsers,
} from 'baileys';
import { resolveBrowser } from './waBrowser.js';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import { config } from '../../config/index.js';
import brand from '../../config/brand.js';
import { attachOutgoingTracker } from '../lib/outgoingCache.js';
import { db } from '../database/db.js';
import { handleMessage } from '../handlers/message.js';
import { handleGroupParticipantsUpdate } from '../handlers/group.js';
import { snitchRecall, repostDeletedEntry } from '../lib/antiGuard.js';
import { markRetrievableMessageDeleted } from '../lib/retrieveStore.js';
import { client } from './client.js';
import { connectionMonitor } from './connectionMonitor.js';
import { filterCrashPayloads } from './payloadSanitizer.js';
import { getLinkedBotPhones } from './sessionManager.js';
import { bindCrmStore } from '../lib/crmStore.js';
import { bindRichSniffer } from '../lib/richSniffer.js';
import { installAudioStickerDecoder, installAudioStickerExtension } from '../lib/soundSticker.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

const logger = pino({ level: 'silent' });


let reconnectAttempts = 0;

// ── Reliable main-session pairing ──────────────────────────────────────────
// One code per "arm". Boot arms ONCE. Auto-reconnects never re-request a code
// on their own — the old design burned a fresh code every ~4 minutes for
// hours (each one invalidating the last), which WhatsApp flags as pairing
// spam; the phone then rejects every entry with "couldn't link device" until
// the number cools down.
let mainPairingArmed = true;                    // one fresh code at first boot
let pairingCodeBudget = Math.max(1, parseInt(process.env.PAIRING_BUDGET || '10', 10));
let pairingBudgetUsed = 0;
let lastCodeIssuedAt = 0;
let currentPairingCode = null;

/**
 * Temporary operational status for the approved main-session re-pair.
 * The code is held in memory only and is returned by server.js only when the
 * caller supplies the separately configured PAIRING_STATUS_TOKEN.
 */
export function getMainPairingStatus() {
  return {
    browser: String(process.env.WA_BROWSER || 'mac').trim().toLowerCase(),
    browserVersion: process.env.WA_BROWSER_VERSION || null,
    code: currentPairingCode,
    issuedAt: lastCodeIssuedAt || null,
    budgetUsed: pairingBudgetUsed,
    budget: pairingCodeBudget,
    registered: !!client.socket?.authState?.creds?.registered,
    connected: !!client.socket?.user,
  };
}

/**
 * Arm a fresh main-session pairing attempt. Exposed for control surfaces
 * (this standalone build has no Telegram panel; the export is dormant but
 * ready for a webhook/HTTP trigger). If the live socket has not spent its
 * code slot the code is requested immediately; otherwise the socket is
 * ended so the reconnect loop opens a fresh, armed socket.
 */
export async function requestMainPairingCode() {
  const sock = client.socket;
  if (!sock) return { ok: false, message: 'Main socket is not up yet — try again in a minute.' };
  if (sock.authState?.creds?.registered) return { ok: false, message: 'Main session is already linked.' };
  if (pairingBudgetUsed >= pairingCodeBudget) {
    return { ok: false, message: `Pairing budget used (${pairingCodeBudget} codes this run). Redeploy to reset it.` };
  }
  const sinceLast = Date.now() - lastCodeIssuedAt;
  if (lastCodeIssuedAt && sinceLast < 90_000) {
    return { ok: false, message: `A code was issued ${Math.round(sinceLast / 1000)}s ago. Wait a moment, then try again.` };
  }
  mainPairingArmed = true;
  if (sock.__pairingCodeUsed) {
    console.log('[CONNECTION] Pairing re-armed: rotating socket for a fresh code...');
    try { sock.end(undefined); } catch (_) {}
    return { ok: true, message: 'Fresh code coming on the next socket.' };
  }
  return { ok: true, message: 'Requesting a fresh code now.' };
}

// Restore the constant clobbered by the pairing patch (getReconnectDelay
// threw ReferenceError on every disconnect — unhandled rejection).
const BASE_DELAY_MS   = config.reconnectLimit === 0 ? 5000 : 5000;
const MAX_DELAY_MS    = config.keepAliveIntervalMs ? 60000 : 60000;

// ── Memory bounds for the in-memory message store ──────────────────────────
const MAX_MSGS_PER_CHAT = 500;
const MAX_TRACKED_CHATS = 2000;

/**
 * Exponential backoff delay: 5s, 10s, 20s, 40s … capped at 60s
 */
function getReconnectDelay(attempt) {
  const base = Math.min(BASE_DELAY_MS * Math.pow(2, attempt - 1), MAX_DELAY_MS);
  // ±25% jitter: without it, a host-wide network blip makes every linked
  // session reconnect on the exact same tick (thundering herd).
  const jitter = base * (0.75 + Math.random() * 0.5);
  return Math.round(jitter);
}

/**
 * Export connection state for the stats endpoint and health checks.
 * Reads from the connectionMonitor singleton.
 */
export function getConnectionState() {
  const health  = connectionMonitor.getHealth();
  const metrics = connectionMonitor.getMetrics();
  const stats   = connectionMonitor.getReconnectStats();
  const state   = connectionMonitor.getState();
  const history = connectionMonitor.getStateHistory();

  return {
    current:            state,
    lastConnectTime:    health.uptime > 0 ? Date.now() - health.uptime : null,
    totalConnects:      stats.successfulReconnects + 1, // +1 for initial connect (not a reconnect)
    totalDisconnects:   stats.failedReconnects,
    totalMessages:      health.totalMessages,
    totalCommands:      metrics.commandsExecuted,
    totalErrors:        health.totalErrors,
    lastIncomingTime:   health.lastIncomingAge != null ? Date.now() - health.lastIncomingAge : null,
    lastOutgoingTime:   health.lastOutgoingAge != null ? Date.now() - health.lastOutgoingAge : null,
    reconnectHistory:   connectionMonitor.getReconnectHistory(),
    stateHistory:       history,
    uptime:             health.uptime,
    latency:             connectionMonitor.heartbeat.getLatency(),
  };
}

// Set once per boot when the main socket is found to be unpaired, so the
// explanation is logged once instead of on every retry.
let mainUnpairedNoticed = false;

export async function connectToWhatsApp() {
  console.log('[CONNECTION] Initializing WhatsApp multi-device connection...');
  connectionMonitor.recordConnecting();

  // Ensure session directory exists
  const sessionDir = path.resolve(config.sessionPath);
  if (!fs.existsSync(sessionDir)) {
    fs.mkdirSync(sessionDir, { recursive: true });
  }

  // The Android companion route must start from a clean main auth state, but
  // the reset must never run again after the first boot or it would erase a
  // newly completed pairing on every Fly restart. Keep the marker alongside
  // the main credential files and preserve any extra-session directories.
  if (String(process.env.RESET_MAIN_SESSION_ON_BOOT || '').toLowerCase() === 'true') {
    const resetMarker = path.join(sessionDir, '.main-session-reset-complete');
    if (!fs.existsSync(resetMarker)) {
      try {
        for (const f of fs.readdirSync(sessionDir)) {
          const p = path.join(sessionDir, f);
          if (fs.statSync(p).isDirectory()) continue;
          fs.rmSync(p, { force: true });
        }
        fs.writeFileSync(resetMarker, `${new Date().toISOString()}\n`, 'utf8');
        console.log('[CONNECTION] One-shot main session reset complete; extra-session directories preserved.');
      } catch (err) {
        console.error('[CONNECTION] One-shot main session reset failed:', err.message || err);
        throw err;
      }
    } else {
      console.log('[CONNECTION] One-shot main session reset already completed; preserving credentials.');
    }
  }

  // Session persistence diagnostics — answers, from the very first log line,
  // WHY the bot re-pairs: if creds.json is missing here but the bot was paired
  // on the previous boot, the session dir is not on the persistent volume and
  // every redeploy starts from scratch.
  {
    const hasCreds = fs.existsSync(path.join(sessionDir, 'creds.json'));
    const fileCount = fs.readdirSync(sessionDir).length;
    console.log(
      `[CONNECTION] Session dir: ${sessionDir} — creds.json ${hasCreds ? 'FOUND (session will be reused)' : 'MISSING (fresh pairing required)'} — ${fileCount} file${fileCount === 1 ? '' : 's'}`
    );
    if (!hasCreds) {
      console.warn(
        `[CONNECTION] Pairing again? creds.json should exist after a successful pair. If the bot was paired before this boot, point SESSION_PATH at the volume mount (got: '${config.sessionPath}')`
      );
    }
  }

  // Resolve the WAWeb version the socket advertises (see core/waVersion.js).
  const { version, source: versionSource } = await resolveWaVersion({ fetchLatest: fetchLatestBaileysVersion });
  console.log(`[CONNECTION] Using WA version: ${version.join('.')} (${versionSource})`);

  // ── Sound stickers: teach the proto the two fields it does not know ────────
  // StickerMessage.audioMessage (26) and Message.audioStickerMessage (134) are
  // absent from the pinned proto, so an incoming sound sticker used to decode
  // to `{}` — no type, no audio. Patch BOTH coders BEFORE the socket exists:
  //
  //   decoder → live messages, quoted copies, and every archive read
  //   encoder → the CRM archive itself. crmStore.saveMessage() persists a
  //             message with proto.WebMessageInfo.encode(), which walks the
  //             generated encoders; with only the decoder installed the audio
  //             half was silently dropped on the way into SQLite, so the
  //             archive fallback in .saudio get / stitch could never find the
  //             sound it was supposed to rescue. Same for relayed copies.
  try {
    if (!installAudioStickerDecoder()) {
      console.warn('[CONNECTION] Sound-sticker decoder patch failed — .saudio get/stitch will not see incoming stickers.');
    }
    if (!installAudioStickerExtension()) {
      console.warn('[CONNECTION] Sound-sticker encoder patch failed — the CRM archive will not keep the audio half.');
    }
  } catch (err) {
    console.warn('[CONNECTION] Sound-sticker proto patch failed:', err.message);
  }

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);

  const sock = makeWASocket({
    version,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger)
    },
    logger,
    printQRInTerminal: !config.pairing.enabled,
    // Platform identity is sent INSIDE the link_code_companion_reg pairing
    // request (companion_platform_id / companion_platform_display). The old
    // ['Ubuntu','Chrome','20.0.0'] tuple claims an ancient Chrome build;
    // Browsers.macOS('Safari') is the tuple Moonson links with in
    // production on this same account — align to the proven presentation.
    browser: resolveBrowser(Browsers),
    markOnlineOnConnect: true,
    syncFullHistory: false,
    connectTimeoutMs: config.connectTimeoutMs || 60000,
    keepAliveIntervalMs: config.keepAliveIntervalMs || 30000,
    retryRequestDelayMs: 2000,
    // In-memory message store for retries and quoted message decryption.
    messageStore: new Map(),
    getMessage: async (key) => {
      const chat = key?.remoteJid;
      if (!chat) return { conversation: '' };
      const store = sock.opts?.messageStore;
      if (!store) return { conversation: '' };
      const msgs = store.get(chat);
      if (!msgs) return { conversation: '' };
      const msg = msgs.get(key.id);
      return msg || { conversation: '' };
    }
  });

  client.socket = sock;

  // ── Outgoing message tracking (powers .delall) ────────────────────────────
  // Wraps sendMessage + relayMessage to record every outgoing id per chat.
  attachOutgoingTracker(sock);

  // ── Stale pairing state cleanup ────────────────────────────────────────────
  // requestPairingCode() sets creds.me (and persists it) the moment a code is
  // requested, but creds.registered only becomes true after the full
  // companion_finish handshake. If a link attempt fails or is abandoned, the
  // session keeps a stale creds.me forever — and every later boot then looks
  // "already paired" to the old creds.me-based gate, so NO fresh code is ever
  // requested while the user keeps entering the original (dead) code.
  if (config.pairing.enabled && !sock.authState.creds.registered && sock.authState.creds.me) {
    console.log('[CONNECTION] Clearing stale pairing state from an earlier failed link attempt');
    delete sock.authState.creds.me;
    delete sock.authState.creds.pairingCode;
    await saveCreds();
  }

  // ── Pairing code request ──────────────────────────────────────────────────
  // NOTE: the code is requested in the connection.update handler below, ONLY
  // after the `qr` event proves the WebSocket session with WA servers is
  // established. Requesting earlier (blind setTimeout after makeWASocket)
  // races the cold-start: on slow hosts the request fires before the WS is
  // ready and WhatsApp issues a code that fails at entry with no error here.

  // flag shared with the handler below — one code per socket lifetime
  let pairingCodeRequested = false;
  const requestPairingCodeOnce = async () => {
    // Gate on `registered` — the ONLY signal that a link actually completed.
    // creds.me is set by requestPairingCode itself and means nothing here.
    if (pairingCodeRequested || sock.authState.creds.registered) return;
    // Arm gate: only an armed attempt (boot or re-arm) issues a code.
    // Plain reconnects must NOT mint codes — see module header notes.
    if (!mainPairingArmed) return;
    if (pairingBudgetUsed >= pairingCodeBudget) {
      console.warn(`[CONNECTION] Pairing budget used (${pairingCodeBudget}) — no further codes this run.`);
      return;
    }
    pairingCodeRequested = true;
    mainPairingArmed = false;
    sock.__pairingCodeUsed = true;
    currentPairingCode = null;
    try {
      const cleanPhone = config.pairing.phoneNumber.replace(/[^0-9]/g, '');
      console.log(`[CONNECTION] Requesting pairing code for: ${cleanPhone}`);
      const code = await sock.requestPairingCode(cleanPhone);
      pairingBudgetUsed += 1;
      lastCodeIssuedAt = Date.now();
      currentPairingCode = code;
      console.log(`\n${'='.repeat(60)}`);
      console.log(`🔑 WHATSAPP PAIRING CODE: ${code}`);
      console.log(`👉 WhatsApp → Settings → Linked Devices → Link a Device`);
      console.log(`   Then "Link with phone number instead".`);
      console.log(`⏱️  Codes expire in a couple of minutes — enter it right away,`);
      console.log(`   digits only (WhatsApp adds the dash itself).`);
      console.log(`${'='.repeat(60)}\n`);
    } catch (err) {
      currentPairingCode = null;
      pairingCodeRequested = false;
      sock.__pairingCodeUsed = false;
      console.error('[CONNECTION] Failed to request pairing code:', err.message || err);
    }
  };

  // ── Auth credentials persistence ──────────────────────────────────────────
  sock.ev.on('creds.update', saveCreds);

  // ── Connection lifecycle ──────────────────────────────────────────────────
  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr && !config.pairing.enabled) {
      console.log('[CONNECTION] Scan this QR code to authenticate:');
      qrcode.generate(qr, { small: true });
    }

    // Pairing mode: the qr event means the WS session is live and ready for
    // auth — this is the earliest safe point to request a pairing code.
    // Fires once per socket; every reconnect creates a new socket and a NEW
    // code (all previously printed codes are invalidated by WhatsApp).
    if (qr && config.pairing.enabled && config.pairing.phoneNumber) {
      if (!pairingCodeRequested) {
        console.log('[CONNECTION] New pairing code below — any older code is now INVALID.');
        await requestPairingCodeOnce();
      }
    }

    if (connection === 'connecting') {
      console.log('[CONNECTION] Connecting to WhatsApp servers...');

    } else if (connection === 'open') {
      currentPairingCode = null;
      reconnectAttempts = 0;
      connectionMonitor.recordConnected(sock);

      const health  = connectionMonitor.getHealth();
      const stats   = connectionMonitor.getReconnectStats();

      console.log(`\n╭───────────────────────────────────╮`);
      console.log(`│         ${brand.name} v${brand.version}         │`);
      console.log(`│                                   │`);
      console.log(`│         ${brand.signature}              │`);
      console.log(`│                                   │`);
      console.log(`│       Successfully Online          │`);
      console.log(`╰───────────────────────────────────╯\n`);
      console.log(`🤖 Logged in as: ${sock.user?.name || 'Bot'} (${sock.user?.id?.split(':')[0]})\n`);
      console.log(`[CONNECTION] Total connects: ${stats.successfulReconnects + 1}, Total disconnects: ${stats.failedReconnects}\n`);

      // Reminder re-arming lives in src/lib/reminderService.js (boot hook
      // in server.js). Its timers survive reconnects, and fire() re-queues
      // on delivery failure for the next boot sweep — nothing to do here.

    } else if (connection === 'close') {
      currentPairingCode = null;
      const statusCode   = lastDisconnect?.error?.output?.statusCode;
      const errorMessage = lastDisconnect?.error?.message || 'Unknown';
      console.log(`[CONNECTION] Disconnect — statusCode: ${statusCode}, reason: ${errorMessage}`);

      connectionMonitor.recordDisconnect(errorMessage, statusCode, errorMessage);

      // Determine whether this disconnect is recoverable
      const disconnectData = lastDisconnect?.error?.data;
      const conflictText = [errorMessage, disconnectData?.tag, disconnectData?.attrs?.reason, disconnectData?.reason]
        .filter(Boolean)
        .join(' ');
      const isStreamConflict = /\bconflict\b/i.test(conflictText);
      const loggedOut          = statusCode === DisconnectReason.loggedOut && !isStreamConflict;
      const connectionReplaced = statusCode === DisconnectReason.connectionReplaced;
      const badSession         = statusCode === DisconnectReason.badSession;

      if (loggedOut) {
        console.error('[CONNECTION] Session logged out by WhatsApp — clearing session. No auto re-pair: redeploy (or a control surface) for a fresh code when ready.');
        db.saveSync();
        try {
          const files = fs.readdirSync(sessionDir);
          // Skip directories (session/extras holds additional linked sessions
          // managed by sessionManager.js — they share this persistent volume).
          for (const f of files) {
            const p = path.join(sessionDir, f);
            if (fs.statSync(p).isDirectory()) continue;
            fs.rmSync(p, { force: true });
          }
          console.log('[CONNECTION] Session cleared. Reconnecting idle — fresh codes are armed per-boot or via requestMainPairingCode().');
        } catch (e) {
          console.error('[CONNECTION] Failed to clear session:', e.message);
        }
        reconnectAttempts = 0;
        setTimeout(connectToWhatsApp, 30000);
        return;
      }

      if (connectionReplaced) {
        console.error('[CONNECTION] Another device opened this session. Bot shutting down to avoid conflicts.');
        db.saveSync();
        process.exit(1);
        return;
      }

      if (badSession) {
        console.error('[CONNECTION] Bad session file detected. Delete session/ and re-pair.');
        db.saveSync();
        process.exit(1);
        return;
      }

      // Recoverable disconnect — attempt reconnect with exponential backoff
      console.warn(`[CONNECTION] Closed (code: ${statusCode}, reason: ${errorMessage}). Attempting reconnect...`);

      // 0 = unlimited reconnects (production), >0 = limited attempts
      const maxAttempts = config.reconnectLimit;
      if (maxAttempts === 0 || reconnectAttempts < maxAttempts) {
        reconnectAttempts++;
        let delay = getReconnectDelay(reconnectAttempts);

        // WhatsApp can report a transient stream conflict with status 401.
        // That is not proof the linked device was logged out: preserve creds
        // and give any overlapping deployment socket time to close.
        if (isStreamConflict && statusCode === DisconnectReason.loggedOut) {
          delay = Math.max(delay, 60_000);
          console.warn('[CONNECTION] Stream conflict (401); preserving auth files and retrying after cooldown.');
        }

        // An unpaired main socket is NOT a failure when the operator links
        // numbers through the web pairing page (that links extra sessions in
        // session/extras/, which serve the chats). Without creds the socket can
        // only sit in "QR refs attempts ended" and retry forever, which fills
        // the logs with fake outages and hammers WhatsApp. Idle it instead and
        // say so once.
        const mainUnpaired = !fs.existsSync(path.join(sessionDir, 'creds.json'));
        if (mainUnpaired && statusCode === 408 && process.env.MAIN_SESSION_PAIR !== 'true') {
          delay = 15 * 60 * 1000;
          if (!mainUnpairedNoticed) {
            mainUnpairedNoticed = true;
            console.warn(
              '[CONNECTION] Main session has no creds — idling retries to 15 min. ' +
              'Linked numbers (session/extras/) keep serving; pair a number at /pair. ' +
              'Set MAIN_SESSION_PAIR=true to keep the old 1-minute QR retry.'
            );
          }
        }
        console.log(`[CONNECTION] Reconnect attempt ${reconnectAttempts}${maxAttempts > 0 ? `/${maxAttempts}` : ' (unlimited)'} in ${delay / 1000}s...`);
        connectionMonitor.recordReconnectAttempt(errorMessage, reconnectAttempts);
        setTimeout(connectToWhatsApp, delay);
      } else {
        console.error(`[CONNECTION] Max reconnect attempts (${maxAttempts}) reached. Shutting down.`);
        db.saveSync();
        process.exit(1);
      }
    }
  });

  // ── Incoming messages ─────────────────────────────────────────────────────
  // Archive every message + stanza for the owner's .crm inspection commands.
  try { bindCrmStore(sock); } catch (err) { console.warn('[crm] store not bound:', err.message); }

  // AI-rich capture for the .sniff safari commands (richSniffer is a
  // separate store from crmStore: decoded payloads only, freely wipeable).
  try { bindRichSniffer(sock); } catch (err) { console.warn('[richSniffer] not bound:', err.message); }

  sock.ev.on('messages.upsert', async (chatUpdate) => {
    if (chatUpdate.type !== 'notify') return;

    // Crash-payload gate: drop bug-bot weapons (OchoVoid-class) before they
    // reach the handler or the message store — see payloadSanitizer.js.
    const incoming = filterCrashPayloads(chatUpdate.messages, 'main');
    for (const rawMessage of incoming) {
      connectionMonitor.recordIncomingMessage(rawMessage);

      // Loop guard: skip messages authored by .pair-linked extra sessions —
      // the main bot never reacts to another linked bot's replies, and the
      // extras skip the main bot's (see sessionManager.js).
      try {
        const rkey = rawMessage?.key;
        if (rkey && (!rkey.remoteJid?.endsWith('@g.us') || rkey.participant)) {
          const authorJid  = rkey.participant || rkey.remoteJid;
          const authorPhone = String(authorJid).split('@')[0].split(':')[0];
          const mainPhone   = sock.user?.id?.split(':')[0]?.split('@')[0];
          if (authorPhone !== mainPhone && getLinkedBotPhones(mainPhone).includes(authorPhone)) continue;
        }
      } catch (_) {}

      // Cache message for getMessage retries
      try {
        const chat = rawMessage?.key?.remoteJid;
        if (chat && rawMessage?.key?.id) {
          const store = sock.opts.messageStore;

          // Evict oldest chat if we've hit the max tracked chats limit
          if (!store.has(chat) && store.size >= MAX_TRACKED_CHATS) {
            const oldestChat = store.keys().next().value;
            store.delete(oldestChat);
          }

          if (!store.has(chat)) {
            store.set(chat, new Map());
          }

          const chatMsgs = store.get(chat);
          chatMsgs.set(rawMessage.key.id, rawMessage);

          // Bound memory: keep last MAX_MSGS_PER_CHAT messages per chat
          if (chatMsgs.size > MAX_MSGS_PER_CHAT) {
            const firstKey = chatMsgs.keys().next().value;
            chatMsgs.delete(firstKey);
          }
        }
      } catch (_) {}

      try {
        await handleMessage(rawMessage, sock);
      } catch (err) {
        connectionMonitor.recordErrorCaught(err);
        console.error('[HANDLER ERROR] Uncaught error in message handler:', err.message || err);
      }
    }
  });

  // ── Group participant events ───────────────────────────────────────────────
  sock.ev.on('group-participants.update', async (update) => {
    connectionMonitor.recordGroupEvent(update);
    try {
      await handleGroupParticipantsUpdate(update, sock);
    } catch (err) {
      console.error('[HANDLER ERROR] Uncaught error in group handler:', err.message || err);
    }
  });

  // ── Anti-delete (snitch): repost deleted messages when enabled ─────────
  sock.ev.on('messages.update', async (updates) => {
    try {
      for (const u of updates) {
        const revoke = u.update?.message?.protocolMessage
          && u.update.message.protocolMessage.type === 0; // REVOKE
        if (!revoke) continue;
        const jid = u.key?.remoteJid;
        if (!jid?.endsWith('@g.us')) continue;
        const groupData = db.getGroup(jid);
        if (!groupData.antidelete) continue;
        const deletedKey = u.update.message.protocolMessage.key;
        markRetrievableMessageDeleted(jid, deletedKey?.id);
        const entry = snitchRecall(jid, deletedKey?.id);
        if (!entry) continue;
        const num = String(entry.sender).split('@')[0].split(':')[0];
        const snitch = async (content) => sock.sendMessage(jid, content, { mentions: [entry.sender] }).catch(() => {});
        if (entry.body && (entry.type === 'conversation' || entry.type === 'extendedTextMessage')) {
          await snitch({
            text: `🗑️ *Anti-delete* — @${num} deleted:\n\n${entry.body.slice(0, 3000)}`,
          });
        } else {
          let reposted = false;
          try {
            reposted = await repostDeletedEntry(sock, jid, entry);
          } catch (mediaErr) {
            console.warn('[ANTIDELETE] Media restore failed:', mediaErr.message || mediaErr);
          }
          if (!reposted) {
            await snitch({
              text: `🗑️ *Anti-delete* — @${num} deleted a *${entry.type}* message. The media could not be recovered.`,
            });
          }
        }
      }
    } catch (err) {
      console.error('[ANTIDELETE] Error:', err.message);
    }
  });

  // ── Anti-call ────────────────────────────────────────────────────────────
  sock.ev.on('call', async (calls) => {
    if (!config.features?.antiCall || !db.getSettings().anticall) return;
    for (const call of calls) {
      if (call.status !== 'offer') continue;
      try {
        await sock.rejectCall(call.id, call.from);
        await sock.sendMessage(call.chatId || call.from, {
          text: '📵 This account does not accept calls. Your call was automatically declined.'
        }).catch(() => {});
      } catch (err) {
        console.error('[ANTICALL] Failed to reject call:', err.message || err);
      }
    }
  });

  // ── Presence updates ──────────────────────────────────────────────────────
  // Track presence to detect stale connections
  sock.ev.on('presence.update', (update) => {
    // Presence updates indicate the connection is alive — record as incoming
    connectionMonitor.heartbeat.recordIncoming();
  });

  // ── Messages sent tracking ────────────────────────────────────────────────
  // connectionMonitor.attachSocket(sock) patches sendMessage to record outgoing
  // messages automatically — no need for a manual wrapper here.

  return sock;
}

export default connectToWhatsApp;
