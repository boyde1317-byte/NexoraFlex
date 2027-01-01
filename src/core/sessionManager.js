// Extra linked sessions: each paired number runs as its own bot for its
// owner (groups + self-chat only, never private DMs with others).
// Pairing codes are requested only after the qr event; one code per
// socket lifetime; stale creds from a failed link are cleared on retry.
import { resolveWaVersion } from './waVersion.js';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  makeCacheableSignalKeyStore,
  fetchLatestBaileysVersion,
  Browsers
} from 'baileys';
import { resolveBrowser } from './waBrowser.js';
import pino from 'pino';
import path from 'path';
import fs from 'fs';

import { config } from '../../config/index.js';
import brand from '../../config/brand.js';
import { fill } from '../../config/strings.js';

// Edit text here
const TEXT = {
  pairingFailed: '⚠️ Pairing for +{phone} did not complete ({reason}). Run {prefix}pair {phone} again for a fresh code.',
  codeExpired: 'code expired / not entered',
  pairingCode: '🔑 *Pairing code for +{phone}:* *{code}*\n\nOn that phone: WhatsApp → Settings → Linked Devices → Link a Device → *Link with phone number instead*, then enter the code.\nDigits only — WhatsApp adds the dash itself. Code expires in a couple of minutes; I will confirm here when it links.',
  pairingFooter: '{botName} • Pairing',
  copyCode: '📋 Copy Code',
  codeRequestFailed: 'code request failed: {error}',
  linked: '🎉 +{phone} is now linked and online{namePart} — it now runs as its own {botName} bot: commands its owner types in groups or their self-chat get full bot replies (owner-only and private-mode gates apply to that owner number).',
  linkedAs: ' as *{name}*',
  backOnline: '🟢 +{phone} is back online.',
  loggedOut: '🚫 +{phone} was logged out (device removed on that phone or by WhatsApp) — session files cleaned. Re-link with {prefix}pair {phone}.',
  freshCode: '🔄 Connection hiccup while waiting for the code for +{phone} — generating a *fresh pairing code* now (any earlier code is invalid). It arrives next; enter the NEW one.',
  socketClosed: 'socket closed (status {status}) before the code was entered{retriesPart}',
  socketClosedRetries: ' (after {count} auto-{retryWord})',
  reconnectFailed: '⚠️ +{phone} failed to reconnect {count} times — session dropped. Re-link with {prefix}pair {phone}.',
  invalidPhone: 'That does not look like a valid phone number — include the country code, e.g. `{prefix}pair 2335XXXXXXXX`.',
  alreadyPaired: '+{phone} is already paired — remove it first with {prefix}delsession {phone}.',
  sessionLimitRequests: 'Session limit reached ({max}) — no new pairing requests accepted.',
  tooManyRequests: 'Too many pending pairing requests — wait for the owner to clear the queue ({prefix}pairrequests).',
  pendingRequest: 'You already have a pending request for +{phone} — wait for it to be approved, denied, or expire (~15 min) before requesting another.',
  mainNumber: 'That is the main bot number — it is already running here.',
  alreadyLinked: '+{phone} is already linked and online. Use {prefix}delsession {phone} first if you want to re-pair it.',
  codeJustIssued: 'A pairing code for +{phone} was just issued and is still waiting to be entered.',
  sessionLimit: 'Session limit reached ({max}). Remove one with {prefix}delsession <number> first.',
  savedSession: '+{phone} already has a saved session on disk. It will reconnect automatically — or remove it with {prefix}delsession {phone}.',
  noSession: 'No session found for +{phone}. Check {prefix}sessions for the list.',
  sessionRemoved: 'Session for +{phone} removed and logged out.',
};
const prefix = () => config.prefix?.[0] || '.';
import { client } from './client.js';
import { attachOutgoingTracker } from '../lib/socket.js';
import { copyResultCard } from '../lib/interactiveKit.js';
import { handleMessage } from '../handlers/message.js';
import { handleGroupParticipantsUpdate } from '../handlers/group.js';
import { filterCrashPayloads } from './payloadSanitizer.js';
import { bindRichSniffer } from '../tools/richSniffer.js';
import { bindCrmStore } from '../lib/crmStore.js';

const logger = pino({ level: 'silent' });

/**
 * Max simultaneously active extra sessions — protects memory/host.
 *
 * Configurable via MAX_EXTRA_SESSIONS in .env (1–50, default 5). Size for
 * RAM first: one linked session costs roughly 60–120MB RSS, so the Fly.io
 * default (512MB shared-cpu-1x) safely hosts ~5. Raise alongside a bigger
 * machine (1GB ≈ 10, 2GB ≈ 20). WhatsApp also flags IPs that link dozens
 * of accounts fast — grow gradually and prefer quality over fleet size.
 */
const MAX_SESSIONS = (() => {
  const n = Number.parseInt(process.env.MAX_EXTRA_SESSIONS, 10);
  if (Number.isNaN(n)) return 5;
  return Math.max(1, Math.min(50, n));
})();
export const MAX_EXTRA_SESSIONS = MAX_SESSIONS;

/** Window the pairing socket stays open waiting for the code entry. */
const PAIRING_WINDOW_MS = 3 * 60 * 1000;

/** Reconnect backoff for already-linked sessions. */
const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 60000;
const RECONNECT_MAX_ATTEMPTS = 10;

/** Root folder for extra-session auth state. */
function extrasRoot() {
  return path.resolve(config.sessionPath, 'extras');
}

/** Registry of every extra session this process knows about. */
const sessions = new Map(); // phone → entry
let resuming = false;

/** Normalize user input to plain digits (accepts +, spaces, JIDs). Exported
 *  for the session plugins' super-owner guards. */
export function normalizeSessionPhone(raw) {
  return normalizePhone(raw);
}

function sessionDir(phone) {
  return path.join(extrasRoot(), phone);
}

/** Normalize user input to plain digits (accepts +, spaces, JIDs). */
function normalizePhone(raw) {
  return String(raw || '')
    .replace(/@s\.whatsapp\.net/g, '')
    .replace(/[^\d]/g, '');
}

function isRegistered(dir) {
  try {
    const creds = JSON.parse(fs.readFileSync(path.join(dir, 'creds.json'), 'utf8'));
    return Boolean(creds?.registered);
  } catch (_) {
    return false;
  }
}

/** Wipe a session dir (recursive, safe if missing). */
function wipeDir(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch (_) {}
}

/** Send a status line to the owner via the MAIN socket (never throws). */
async function notifyMain(notifyJid, text) {
  try {
    if (notifyJid && client.socket?.user) {
      await client.socket.sendMessage(notifyJid, { text });
    }
  } catch (_) {}
}

/** JID of the first super owner — paired-session lifecycle DMs target them. */
function superOwnerJid() {
  const num = config.superOwner?.[0];
  return num ? `${num}@s.whatsapp.net` : null;
}

/**
 * Send a paired-session STATUS message to the super owner's DM, plus the
 * chat the .pair command ran in (deduped when they're the same chat). The
 * pairing CODE itself must never go through here — it stays in the
 * command chat via notifyMain (secrets don't get duplicated around).
 */
export async function notifyStatus(notifyJid, text) {
  const sj = superOwnerJid();
  if (notifyJid && notifyJid !== sj) await notifyMain(notifyJid, text);
  if (sj) await notifyMain(sj, text);
}

/**
 * Phone numbers of every linked bot socket (main + extras), excluding the
 * given one — used by both this module and the main connection to skip
 * messages authored by other linked bots (loop guard).
 */
export function getLinkedBotPhones(excludePhone) {
  const phones = new Set();
  const main = client.socket?.user?.id?.split(':')[0]?.split('@')[0];
  if (main) phones.add(main);
  for (const p of sessions.keys()) phones.add(p);
  phones.delete(excludePhone);
  return [...phones];
}

/** List every extra session, active or on-disk. */
export function listSessions() {
  const out = [];
  for (const [phone, s] of sessions.entries()) {
    out.push({
      phone,
      jid: s.jid || null,
      name: s.name || null,
      status: s.status,
      connectedAt: s.connectedAt || null,
      lastError: s.lastError || null,
      active: s.status === 'online',
    });
  }
  return out;
}

/**
 * Read the live pairing state of one phone — powers the free web pairing
 * page (src/web/pairWeb.js). The pairing CODE itself is returned here and
 * shown only to the web visitor holding the matching polling token; it is
 * never sent over WhatsApp for web pairs (no notifyJid).
 */
export function getPairingState(rawPhone) {
  const phone = normalizePhone(rawPhone);
  const s = sessions.get(phone);
  if (!s) return null;
  return {
    phone,
    status: s.status,                    // starting|awaiting_code|online|reconnecting|retrying|failed
    pairingCode: s.pairingCode || null,   // set once WhatsApp issues the code
    name: s.name || null,                 // WhatsApp display name once linked
    lastError: s.lastError || null,
  };
}

/**
 * Build and connect one extra session socket.
 * `phase` is 'pairing' (fresh, waiting for code entry) or 'resume'
 * (creds registered, just reconnecting).
 */
async function spawnSessionSocket(phone, phase, notifyJid) {
  const entry = sessions.get(phone);
  const dir = sessionDir(phone);
  fs.mkdirSync(dir, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(dir);

  // Same resolver as the primary socket: a stale build here means this extra
  // session never finishes the handshake (405) while the main bot looks fine.
  const { version } = await resolveWaVersion({ fetchLatest: fetchLatestBaileysVersion });

  const sock = makeWASocket({
    version,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger)
    },
    logger,
    // Same proven presentation as the main connection — see header notes.
    browser: resolveBrowser(Browsers),
    markOnlineOnConnect: true,
    syncFullHistory: false,
    connectTimeoutMs: 60000,
    keepAliveIntervalMs: 15000,
    retryRequestDelayMs: 2000,
    messageStore: new Map(),
    getMessage: async (key) => {
      const chat = key?.remoteJid;
      const store = sock.opts?.messageStore;
      const msgs = chat && store ? store.get(chat) : null;
      const msg = msgs ? msgs.get(key.id) : null;
      return msg || { conversation: '' };
    }
  });

  entry.sock = sock;

  // Extra sessions receive their own messages.upsert stream. Bind the
  // Meta-AI rich-response sniffer here as well as on the main socket; without
  // this, `.sniff` stays empty whenever the linked number (rather than the
  // main account) is the account talking to Meta AI.
  try { bindRichSniffer(sock); } catch (err) {
    console.warn(`[richSniffer] +${phone} not bound:`, err.message || err);
  }

  // The CRM archive needs the same treatment: linked numbers serve the chats
  // whenever the main session is unpaired (session/extras/), and the main
  // socket's bind never sees their traffic. Without this, data/crmdb.db stays
  // empty and .crm has nothing to inspect. bind() is WeakSet-guarded, so the
  // main-socket bind and this one cannot double-archive.
  try { bindCrmStore(sock); } catch (err) {
    console.warn(`[crm] +${phone} not bound:`, err.message || err);
  }

  // ── Outgoing message tracking (powers .delall) ── same wrapper as main ──
  attachOutgoingTracker(sock);
  entry.reconnectAttempts = entry.reconnectAttempts || 0;

  // ── Full-bot mode markers ────────────────────────────────────────────────
  // serializer.resolveIsOwner and handleMessage's guards key off these.
  sock._nexoraExtraSession = true;
  sock._nexoraSessionPhone = phone;

  // Echo guard: this session processes fromMe, so its own outgoing sends
  // must never re-enter handleMessage (the bot would answer itself).
  const sentIds = new Set();
  const origSendMessage = sock.sendMessage.bind(sock);
  sock.sendMessage = async (...args) => {
    const result = await origSendMessage(...args);
    try {
      const id = result?.key?.id;
      if (id) {
        sentIds.add(id);
        if (sentIds.size > 3000) sentIds.delete(sentIds.values().next().value);
      }
    } catch (_) {}
    return result;
  };

  sock.ev.on('creds.update', saveCreds);

  let codeRequested = false;
  let pairingTimer = null;

  const teardownPairing = async (reason) => {
    if (pairingTimer) clearTimeout(pairingTimer);
    entry.status = 'failed';
    entry.lastError = reason;
    entry.sock = null;
    try { sock.ev.removeAllListeners(); } catch (_) {}
    try { sock.end(undefined); } catch (_) {}
    // creds.me set by requestPairingCode without a completed link is stale —
    // wipe it so the next .pair starts truly fresh (see header notes).
    wipeDir(dir);
    await notifyMain(
      notifyJid,
      fill(TEXT.pairingFailed, { phone, reason, prefix: prefix() })
    );
  };

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr && phase === 'pairing' && !codeRequested && !sock.authState.creds.registered) {
      codeRequested = true;
      try {
        const code = await sock.requestPairingCode(phone);
        entry.pairingCode = code;
        entry.status = 'awaiting_code';
        // Pairing window: if the code isn't entered in time, tear down.
        pairingTimer = setTimeout(() => {
          if (!sock.authState.creds.registered) {
            teardownPairing(TEXT.codeExpired);
          }
        }, PAIRING_WINDOW_MS);
        // Send the code with a native 📋 Copy Code button (cta_copy) —
        // mistyping 8 digits is the #1 way a pairing fails. copyResultCard
        // falls back to plain text automatically when rich is off/failed.
        const codeMsg = fill(TEXT.pairingCode, { phone, code });
        try {
          if (client.socket?.user) {
            await copyResultCard(client.socket, notifyJid, {
              text: codeMsg,
              footer: fill(TEXT.pairingFooter, { botName: brand.name }),
              copyLabel: TEXT.copyCode,
              copyValue: code
            });
          } else {
            await notifyMain(notifyJid, codeMsg);
          }
        } catch (_) {
          await notifyMain(notifyJid, codeMsg);
        }
      } catch (err) {
        await teardownPairing(fill(TEXT.codeRequestFailed, { error: err.message || err }));
      }
      return;
    }

    if (connection === 'open') {
      if (pairingTimer) clearTimeout(pairingTimer);
      const wasReconnecting = entry.status === 'reconnecting';
      // First completed login? Covers both the direct path and the
      // resume-after-515 path (linking socket closes right after the code
      // is accepted; the RESUME socket completes the login).
      const firstLink = !entry.everOnline;
      entry.status = 'online';
      entry.jid = sock.user?.id || `${phone}@s.whatsapp.net`;
      entry.name = sock.user?.name || null;
      entry.connectedAt = Date.now();
      entry.reconnectAttempts = 0;
      entry.everOnline = true;
      if (phase === 'pairing' || firstLink) {
        console.log(`[SESSION] +${phone} linked — online as ${entry.name || phone}`);
        await notifyStatus(notifyJid, fill(TEXT.linked, { phone, botName: brand.name, namePart: entry.name ? fill(TEXT.linkedAs, { name: entry.name }) : '' }));
      } else {
        console.log(`[SESSION] +${phone} reconnected`);
        // Only after an actual drop — a routine resume stays silent.
        if (wasReconnecting) {
          await notifyStatus(notifyJid, fill(TEXT.backOnline, { phone }));
        }
      }
      return;
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const loggedOut = statusCode === DisconnectReason.loggedOut;

      if (loggedOut) {
        entry.status = 'logged_out';
        entry.sock = null;
        try { sock.ev.removeAllListeners(); } catch (_) {}
        wipeDir(dir);
        sessions.delete(phone);
        console.log(`[SESSION] +${phone} logged out by WhatsApp — session removed`);
        await notifyStatus(notifyJid, fill(TEXT.loggedOut, { phone, prefix: prefix() }));
        return;
      }

      if (phase === 'pairing') {
        // The phone may have ALREADY accepted the code when the socket
        // closes — baileys sets creds.registered=true at the companion
        // identity exchange (the moment the code is entered), and WhatsApp
        // then closes the linking socket with a 515 "restart required" to
        // finish the login. Tearing down there stranded the phone on
        // "logging in…" forever. Registered creds → resume to completion.
        const registered = sock.authState.creds.registered || isRegistered(dir);
        if (registered) {
          // (the loggedOut branch above already returned for 401)
          console.log(`[SESSION] +${phone} pairing socket closed (status ${statusCode ?? 'unknown'}) after the code was accepted — resuming to complete the login`);
          if (pairingTimer) clearTimeout(pairingTimer);
          entry.status = 'reconnecting';
          entry.sock = null;
          try { sock.ev.removeAllListeners(); } catch (_) {}
          setTimeout(() => {
            spawnSessionSocket(phone, 'resume', notifyJid).catch((err) => {
              console.error(`[SESSION] +${phone} post-pairing resume failed:`, err.message || err);
            });
          }, 3000);
          return;
        }
        // Closed BEFORE the code was entered. A transient drop here (515
        // restart-required is the common one behind Railway's proxy) should
        // not kill the whole pairing attempt — respawn fresh creds, request
        // a NEW code automatically, and tell the requester to use that one.
        const transient =
          statusCode === 515 || statusCode === 428 || statusCode === undefined;
        entry.pairingRetries = (entry.pairingRetries || 0) + 1;
        if (transient && entry.pairingRetries <= 2) {
          console.log(`[SESSION] +${phone} pairing socket dropped (status ${statusCode ?? 'unknown'}) before code entry — auto-retry ${entry.pairingRetries}/2 with a fresh code`);
          if (pairingTimer) clearTimeout(pairingTimer);
          entry.status = 'retrying';
          entry.sock = null;
          try { sock.ev.removeAllListeners(); } catch (_) {}
          try { sock.end(undefined); } catch (_) {}
          wipeDir(dir); // stale creds.me from the aborted code request
          try {
            await notifyStatus(notifyJid, fill(TEXT.freshCode, { phone }));
          } catch (_) {}
          setTimeout(() => {
            spawnSessionSocket(phone, 'pairing', notifyJid).catch((err) => {
              console.error(`[SESSION] +${phone} pairing auto-retry failed:`, err.message || err);
            });
          }, 3000);
          return;
        }
        await teardownPairing(fill(TEXT.socketClosed, {
          status: statusCode ?? 'unknown',
          retriesPart: entry.pairingRetries > 1
            ? fill(TEXT.socketClosedRetries, { count: entry.pairingRetries - 1, retryWord: entry.pairingRetries === 2 ? 'retry' : 'retries' })
            : '',
        }));
        return;
      }

      // Linked session dropped — reconnect with backoff.
      entry.status = 'reconnecting';
      entry.sock = null;
      const attempts = (entry.reconnectAttempts || 0) + 1;
      entry.reconnectAttempts = attempts;
      if (attempts > RECONNECT_MAX_ATTEMPTS) {
        sessions.delete(phone);
        await notifyStatus(notifyJid, fill(TEXT.reconnectFailed, { phone, count: RECONNECT_MAX_ATTEMPTS, prefix: prefix() }));
        return;
      }
      const baseDelay = Math.min(RECONNECT_BASE_MS * Math.pow(2, attempts - 1), RECONNECT_MAX_MS);
      // ±25% jitter desynchronizes the fleet after a shared network blip
      const delay = Math.round(baseDelay * (0.75 + Math.random() * 0.5));
      console.log(`[SESSION] +${phone} dropped (status ${statusCode ?? 'unknown'}) reconnect attempt ${attempts} in ${delay / 1000}s`);
      setTimeout(() => {
        spawnSessionSocket(phone, 'resume', notifyJid).catch((err) => {
          console.error(`[SESSION] +${phone} reconnect failed:`, err.message || err);
        });
      }, delay);
    }
  });

  // ── Incoming messages: same dispatch as the main connection ──────────────
  sock.ev.on('messages.upsert', async (chatUpdate) => {
    if (chatUpdate.type !== 'notify' && chatUpdate.type !== 'append') return;
    if (chatUpdate.type === 'append') chatUpdate.messages = chatUpdate.messages.filter(m => Date.now() - Number(m.messageTimestamp || 0) * 1000 < 300000);
    // Crash-payload gate: same drop policy as the main connection
    // (src/core/payloadSanitizer.js) — extras are equally targetable.
    const incoming = filterCrashPayloads(chatUpdate.messages, `+${phone}`);
    for (const rawMessage of incoming) {
      const key = rawMessage?.key;
      if (!key?.remoteJid) continue;

      // Never re-process our own outgoing sends (echo guard, see header).
      if (sentIds.has(key.id)) continue;

      // fromMe here = the paired account's own messages. Full-bot mode runs
      // their commands in groups and their self-chat ONLY — never in their
      // private chats with other people, where a bot reply would leak into
      // the owner's personal conversations.
      if (key.fromMe) {
        const isGroup  = key.remoteJid.endsWith('@g.us');
        const selfChat = key.remoteJid.split('@')[0].split(':')[0] === phone;
        if (!isGroup && !selfChat) continue;
      }

      // Cross-bot guard: skip messages authored by the main bot or another
      // linked session, so paired bots never react to each other's replies
      // (and cannot be chained into loops in shared groups).
      if (!key.remoteJid.endsWith('@g.us') || key.participant) {
        const authorJid = key.participant || key.remoteJid;
        const authorPhone = String(authorJid).split('@')[0].split(':')[0];
        if (authorPhone !== phone && getLinkedBotPhones(phone).includes(authorPhone)) continue;
      }

      // Cache for getMessage retries (bounded like the main store)
      try {
        const chat = rawMessage?.key?.remoteJid;
        if (chat && rawMessage?.key?.id) {
          const store = sock.opts.messageStore;
          if (!store.has(chat)) store.set(chat, new Map());
          const chatMsgs = store.get(chat);
          chatMsgs.set(rawMessage.key.id, rawMessage);
          if (chatMsgs.size > 500) chatMsgs.delete(chatMsgs.keys().next().value);
        }
      } catch (_) {}
      try {
        await handleMessage(rawMessage, sock);
      } catch (err) {
        console.error(`[SESSION] +${phone} handler error:`, err.message || err);
      }
    }
  });

  sock.ev.on('group-participants.update', async (update) => {
    try {
      await handleGroupParticipantsUpdate(update, sock);
    } catch (err) {
      console.error(`[SESSION] +${phone} group handler error:`, err.message || err);
    }
  });

  return sock;
}

/**
 * Start a pairing flow for a new number.
 * Resolves immediately with { phone, status } — the code itself is delivered
 * as a follow-up message to `notifyJid` once WA issues it, because the code
 * only exists after the socket's WS session is live.
 */
// ── Pairing requests (interactive approval flow) ─────────────────────────────
// .pair by anyone EXCEPT the super owner files a request here; the super
// owner gets an interactive Approve/Deny card in their DM (.pairapprove /
// .pairdeny / .pairrequests). In-memory by design — requests live for
// minutes, not across restarts.
const pairRequests = new Map(); // phone → { phone, dmJid, chatJid, name, ts }
const PAIR_REQUEST_TTL_MS = 15 * 60 * 1000;
const MAX_PAIR_REQUESTS = 10;

function prunePairRequests() {
  const now = Date.now();
  for (const [phone, req] of pairRequests) {
    if (now - req.ts > PAIR_REQUEST_TTL_MS) pairRequests.delete(phone);
  }
}

/**
 * File a pairing request from a non-super-owner user. Throws with a plain
 * message on validation failure; returns { phone, duplicate } otherwise.
 */
export function addPairRequest(rawPhone, { dmJid, chatJid, name }) {
  prunePairRequests();
  const phone = normalizePhone(rawPhone);
  if (phone.length < 7) {
    throw new Error(fill(TEXT.invalidPhone, { prefix: prefix() }));
  }
  if (sessions.has(phone)) {
    throw new Error(fill(TEXT.alreadyPaired, { phone, prefix: prefix() }));
  }
  if (sessions.size >= MAX_EXTRA_SESSIONS) {
    throw new Error(fill(TEXT.sessionLimitRequests, { max: MAX_EXTRA_SESSIONS }));
  }
  if (pairRequests.has(phone)) return { phone, duplicate: true };
  if (pairRequests.size >= MAX_PAIR_REQUESTS) {
    throw new Error(fill(TEXT.tooManyRequests, { prefix: prefix() }));
  }
  // One pending request per REQUESTER: a user can't queue several numbers
  // at once — the super owner handles one decision at a time.
  const mine = [...pairRequests.values()].find(r => r.dmJid === dmJid);
  if (mine) {
    throw new Error(fill(TEXT.pendingRequest, { phone: mine.phone }));
  }
  pairRequests.set(phone, { phone, dmJid, chatJid, name, ts: Date.now() });
  return { phone, duplicate: false };
}

/** Pending requests (TTL-pruned, newest first). */
export function getPairRequests() {
  prunePairRequests();
  return [...pairRequests.values()].sort((a, b) => b.ts - a.ts);
}

/** Look up a pending request by id/phone WITHOUT consuming it. */
export function peekPairRequest(idOrPhone) {
  prunePairRequests();
  return pairRequests.get(normalizePhone(idOrPhone)) || null;
}

/** Consume (remove) a pending request — only after it was acted on. */
export function removePairRequest(idOrPhone) {
  return pairRequests.delete(normalizePhone(idOrPhone));
}

export async function pairSession(rawPhone, { notifyJid } = {}) {
  const phone = normalizePhone(rawPhone);
  if (phone.length < 7) {
    throw new Error(fill(TEXT.invalidPhone, { prefix: prefix() }));
  }

  // Can't pair the main bot's own number
  const mainPhone = client.socket?.user?.id?.split(':')[0]?.split('@')[0];
  if (mainPhone && phone === mainPhone) {
    throw new Error(TEXT.mainNumber);
  }

  const existing = sessions.get(phone);
  if (existing && (existing.status === 'online' || existing.status === 'awaiting_code')) {
    throw new Error(
      existing.status === 'online'
        ? fill(TEXT.alreadyLinked, { phone, prefix: prefix() })
        : fill(TEXT.codeJustIssued, { phone })
    );
  }

  const activeCount = [...sessions.values()].filter((s) => s.status === 'online' || s.status === 'awaiting_code' || s.status === 'reconnecting').length;
  if (activeCount >= MAX_EXTRA_SESSIONS) {
    throw new Error(fill(TEXT.sessionLimit, { max: MAX_EXTRA_SESSIONS, prefix: prefix() }));
  }

  const dir = sessionDir(phone);
  if (fs.existsSync(dir)) {
    if (isRegistered(dir)) {
      throw new Error(fill(TEXT.savedSession, { phone, prefix: prefix() }));
    }
    // Stale, never-completed link attempt — start fresh (see header notes).
    wipeDir(dir);
  }

  sessions.set(phone, {
    phone,
    status: 'starting',
    sock: null,
    jid: null,
    name: null,
    connectedAt: null,
    lastError: null,
    reconnectAttempts: 0,
    pairingCode: null,
  });

  await spawnSessionSocket(phone, 'pairing', notifyJid);
  return { phone, status: sessions.get(phone).status };
}

/**
 * Reconnect every saved (already-linked) extra session at boot.
 */
export async function resumeExtraSessions() {
  if (resuming) return;
  resuming = true;
  try {
    const root = extrasRoot();
    if (!fs.existsSync(root)) return;
    const dirs = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'creds.json')));
    for (const phone of dirs) {
      if (sessions.has(phone)) continue;
      if (!isRegistered(path.join(root, phone))) continue;
      sessions.set(phone, {
        phone,
        status: 'starting',
        sock: null,
        jid: `${phone}@s.whatsapp.net`,
        name: null,
        connectedAt: null,
        lastError: null,
        reconnectAttempts: 0,
        pairingCode: null,
      });
      console.log(`[SESSION] Resuming saved session +${phone}`);
      spawnSessionSocket(phone, 'resume', null).catch((err) => {
        console.error(`[SESSION] Resume of +${phone} failed:`, err.message || err);
      });
    }
  } finally {
    resuming = false;
  }
}

/**
 * Super owner power: log out and remove EVERY paired session at once —
 * both live registry entries and any leftover registered dirs on disk
 * (e.g. a session that failed to resume at boot).
 */
export async function removeAllSessions() {
  const results = [];

  const target = new Set(sessions.keys());

  // Catch saved-but-not-resumed sessions on disk too
  try {
    const root = extrasRoot();
    if (fs.existsSync(root)) {
      for (const d of fs.readdirSync(root)) {
        if (fs.existsSync(path.join(root, d, 'creds.json'))) target.add(normalizePhone(d));
      }
    }
  } catch (_) {}

  for (const phone of target) {
    try {
      await removeSession(phone);
      results.push({ phone, ok: true });
    } catch (err) {
      results.push({ phone, ok: false, error: err.message || String(err) });
    }
  }
  return results;
}

/**
 * Log out and remove an extra session.
 */
export async function removeSession(rawPhone) {
  const phone = normalizePhone(rawPhone);
  const entry = sessions.get(phone);
  const dir = sessionDir(phone);
  const onDisk = fs.existsSync(dir);

  if (!entry && !onDisk) {
    throw new Error(fill(TEXT.noSession, { phone, prefix: prefix() }));
  }

  if (entry?.sock) {
    try {
      await entry.sock.logout();
    } catch (_) {
      try { entry.sock.end(undefined); } catch (_) {}
    }
    try { entry.sock.ev.removeAllListeners(); } catch (_) {}
  }

  wipeDir(dir);
  sessions.delete(phone);

  return {
    phone,
    wasOnline: entry?.status === 'online',
    message: fill(TEXT.sessionRemoved, { phone }),
  };
}
