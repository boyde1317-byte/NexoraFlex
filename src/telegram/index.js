/**
 * index.js — NEXORA Telegram control panel.
 *
 * A Telegram front-end for the NEXORA-MD multi-session engine: the same
 * sessionManager that powers the WhatsApp .pair flow, driven from Telegram
 *   • /pair    — admins pair directly, the pairing code lands in this chat
 *   • non-admins file a request → inline Approve/Deny keyboard for admins
 *   • /sessions /pairrequests /unpair /logoutall /reload — full lifecycle
 *   • /status /restart — per-user connection health + session restart,
 *     scoped to sessions the user linked themselves (pairedBy binding)
 * Security posture (2026-10 hardening):
 *   • Private-chat-only: pairing codes, session lists and fleet controls
 *     are refused in group chats — one warning per chat, then silence.
 *   • Rate limits: 6 pair attempts / 60s per Telegram user, plus a 60s
 *     accounts or fresh sessions spammed into fleet slots.
 *   • Ownership: every paired session records the Telegram id that
 *     requested it; non-admin /status & /restart see and touch only
 *     their own numbers. The full fleet roster stays admin-only.
 *   • session lifecycle alerts mirror to the owner's Telegram DM
 *   • NO folder-scanning session database — sessionManager is the single
 *   • Community-gated self-pairing is the normal path; admin approval is the
 *     fallback when community verification is temporarily unavailable.
 * Env (all optional — when TELEGRAM_BOT_TOKEN is unset this layer is inert):
 *   TELEGRAM_OWNER_ID    — owner's Telegram user id (full control)
 *   TELEGRAM_ADMIN_IDS   — comma-separated extra admin ids (optional)
 * Extra admins can also be granted at runtime with /addadmin (owner only),
 * stored in database/telegram_admins.json.
 */
import TelegramBot from 'node-telegram-bot-api';
import fs from 'fs';
import path from 'path';

// Developer contact shown on the main menu
const DEV_CONTACT = { name: 'Nexora Panel', url: 'https://t.me/NexoraConnect3Crbot' };

// Branded banner for /start (best-effort; absent file just logs a warning)
const BANNER_PATH = path.join(process.cwd(), 'media', 'images', 'banners', 'nexora-banner.jpg');

import { config } from '../../config/index.js';
import { sendRich, renderTable, esc } from './rich.js';
import { verifyPairingGate, SUPPORT_GROUP_LINK, CHANNEL_LINK } from './gate.js';
import { MAJOR_COMMANDS, runWhatsAppCommand, runPendingAction, attachBot } from './commander.js';
import { requestMainPairingCode } from '../core/connection.js';
import {
  pairSession,
  addPairRequest,
  getPairRequests,
  peekPairRequest,
  removePairRequest,
  listSessions,
  activeSessionSockets,
  removeSession,
  removeAllSessions,
  resumeExtraSessions,
  restartSession,
  MAX_EXTRA_SESSIONS,
} from '../core/sessionManager.js';
import {
  registerTelegramSender,
  setTelegramOwnerChat,
  telegramJid,
  sendToTelegramChat,
} from './bridge.js';
import { fill } from '../../config/strings.js';

// Edit text here
const TEXT = {
  error: "❌ {error}",
  checkingPhoneAgainstSupport: "⏳ Checking *+{phone}* against the support group and channel…",
  restartingCountSession: "🔁 Restarting {count} session(s)…",
  restartingPhone: "🔁 Restarting +{phone}…",
  openingPairingChannelPhone: "⏳ Opening a pairing channel for *+{phone}*…",
  approvingPhone: "⏳ Approving +{phone}…",
  botnameControlMainMenu: "⚡ *{botName} Control* — main menu",
  pairNumberSendPair: "🔑 *Pair a number*\n\nSend: `/pair <number>` — e.g. `/pair 233XXXXXXXXX`\nThe pairing code will land right here in this chat.",
  pairNumberSendPair2: "🔑 *Pair a number*\n\nSend: `/pair <number>` — e.g. `/pair 233XXXXXXXXX`\nNo admin approval needed — just join the group and follow the channel first (buttons below).",
  reconnectingAllSavedSessions: "🔄 Reconnecting all saved sessions…",
  noPendingPairingRequests: "No pending pairing requests.",
  pendingPairingRequestsCount: "📋 *Pending Pairing Requests ({count})*\n\n{lines}\n\nApprove: `/pairapprove <number>` · Deny: `/pairdeny <number>`",
  loggingOutEveryPaired: "⏳ Logging out every paired session…",
  broadcastingCountSession: "📢 Broadcasting to {count} session(s)…",
  phoneReconnectingFromIts: "🔄 *+{phone} is reconnecting* from its saved credentials — I'll confirm here once it's back online.",
  restartFailedError: "❌ Restart failed: {error}",
  pairingChannelOpenPhone: "🔌 *Pairing channel open for +{phone}.*\n\nThe code arrives in the next message — enter it on that phone within a couple of minutes:\nWhatsApp → Settings → Linked Devices → Link a Device → *Link with phone number instead*.",
  pairingFailedError: "❌ *Pairing failed:* {error}",
  approvedPairingChannelOpen: "✅ *Approved — pairing channel open for +{phone}.* The code is being delivered to the requester.",
  pairingFailedAfterApproval: "❌ *Pairing failed after approval:* {error}\n\nThe request was kept — retry or /pairdeny {phone}.",
  savedSessionsReconnectingCheck: "✅ Saved sessions reconnecting — check Sessions in a minute.",
  errorNobodyActedTime: "~~{error}~~\n\n(nobody acted on this in time)",
  pairingRequestPhoneDenied: "📶 Pairing request for +{phone} — *DENIED* ✅",
  pairingRequestPhoneApproved: "📶 Pairing request for +{phone} — *APPROVED* ✅ — code delivering to the requester.",
  fleetWipedOkSession: "🧹 *Fleet wiped:* {ok} session(s) logged out.\n\n{value}",
  savedSessionsReconnectingCheck2: "✅ Saved sessions reconnecting — check /sessions in a minute.",
  broadcastCompleteTotalsentGroup: "✅ Broadcast complete — *{totalSent}* group(s) reached.{failBlock}",
  noLinkedSessionsYet: "No linked sessions yet — tap *Pair a number* below.",
  noSessionsLinkedFrom: "No sessions linked from your account yet.\nSelf-pair one with /pair <number> — the number just has to be in the support group and following the channel.",
  youHaveCountLinked: "You have {count} linked sessions — pick one:\n{value}",
  noSessionLinkedFrom: "No session linked from your account yet — pair one with /pair <number>.",
  phoneIsnLinkedFrom: "🔒 +{phone} isn't linked from your account — you can only restart your own sessions.",
  noOnlineSessionsRestart: "No online sessions to restart — check /sessions.",
  thatDoesnLookLike: "❌ That doesn't look like a valid number — 7-15 digits with country code, e.g. `/pair 2335XXXXXXXX`.",
  dropLeadingUseCountry: "❌ Drop the leading 0 — use the country code instead (e.g. 233…).",
  slowDownMomentToo: "⏳ Slow down a moment — too many pairing attempts in the last minute.",
  aPairingAttemptPhone: "⏳ A pairing attempt for *+{phone}* was made less than a minute ago — give it a moment, then try again.",
  fleetFullMaxextrasessionsMaxextrasessions: "⚠️ *Fleet full ({maxExtraSessions}/{maxExtraSessions})* — remove one first with /unpair <number>.",
  adminOnly: "🔒 Admin only.",
  noPendingRequestNumber: "❌ No pending request for that number — see /pairrequests.",
  severalRequestsPendingPick: "Several requests pending — pick one: {value}",
  deniedRequestPhone: "🚫 Denied the request for +{phone}.",
  pairingApprovalPhoneAlready: "⏳ Pairing approval for +{phone} is already being processed.",
  usageUnpairNumber: "Usage: `/unpair <number>`",
  phoneUnpairedLoggedOut: "✅ *+{phone}* unpaired and logged out.",
  ownerOnly: "🔒 Owner only.",
  usageBroadcastMessageSends: "Usage: `/broadcast <message>` — sends to every group of every linked session.",
  noOnlineSessionsBroadcast: "⚠️ No online sessions to broadcast through.",
  usageAddadminTelegramUser: "Usage: `/addadmin <telegram_user_id>`",
  adminAddedId: "✅ Admin added: {id}",
  phoneIsnThroughCommunity: "🔒 *+{phone} isn't through the community gate yet.*\n\nYou must join *both* first — still missing: {missing}.\nTap the buttons below, then press *check again*.",
  couldnVerifyCommunityGate: "⚠️ Couldn't verify the community gate right now ({value}). Your request for *+{phone}* went to the admin queue instead — you'll be approved shortly.",
  requestRejectedError: "❌ *Request rejected:* {error}",
  pairingChannelOpenPhone2: "🔌 *Pairing channel open for +{phone}.*\n\n{value}The code arrives in the next message — enter it on that phone within a couple of minutes:\nWhatsApp → Settings → Linked Devices → Link a Device → *Link with phone number instead*.",
  titlePrivateChatOnly: "🔒 Private chat only",
  pairingCodesSessionLists: "Pairing codes, session lists and fleet controls are sensitive — they only run in a <b>private chat</b> with me.\nTap me → <code>/start</code> → run the command there.",
  menu: "⬅️ Menu",
  joinSupportGroup: "👥 Join Support Group",
  followChannel: "📣 Follow Channel",
  iJoinedBothCheck: "✅ I’ve joined both — check again",
  approve: "✅ Approve",
  deny: "❌ Deny",
  sessions: "⚡ Sessions",
  pairNumber: "🔑 Pair a number",
  help: "❓ Help",
  reloadFleet: "🔁 Reload fleet",
  pairRequests: "📥 Pair requests",
  contactDev: "👤 Contact Dev",
  refresh: "🔄 Refresh",
  titleLinkedSessionsCountMaxextrasessions: "📋 Linked Sessions ({count}/{maxExtraSessions})",
  titleYourSessionsCount: "📋 Your Sessions ({count})",
  titleBotnameTelegramCommandGuide: "📚 {botName} Telegram Command Guide",
  blockquoteLinesBlockquote: "<blockquote>{lines}</blockquote>",
  bSafetyBPairing: "🔐 <b>Safety</b> — pairing and fleet commands run in our <b>private chat only</b> (pairing codes never land in a group), pairing is rate-limited per user and per number, and every session is bound to the account that linked it — /status and /restart only ever touch your own numbers.",
  bCommunityGateB: "🔐 <b>Community gate</b> — self-pairing requires the number to be in the support group and following the channel:\n👥 {value}\n📣 {value2}\nAdmins keep the direct-pair bypass; approval commands still cover fallback cases.",
  bMajorWhatsappCommands: "⚡ <b>Major WhatsApp commands</b> — <code>.menu</code> · <code>.rank</code> · <code>.profile</code> · <code>.balance</code> · <code>.daily</code> · <code>.play</code> · <code>.wiki</code> · <code>.ai</code> · <code>.gacha</code> — all work unchanged on every linked number. Full list: <code>.menu</code> on WhatsApp.",
  titleAdminsOnly: "🔒 Admins only",
  engineCommandsRunAs: "Engine commands run as the owner’s linked number — economy, XP, and cooldowns all hit the real account. They are reserved for admins.\nYou can still self-pair: /pair <number> after joining the group and following the channel.",
  titleRunAnyEngineCommand: "🧩 Run any engine command",
  usageCodeCmdLt: "Usage: <code>/cmd &lt;command&gt; [args]</code> — e.g. <code>/cmd wiki Jupiter</code>\nRuns the real WhatsApp-side plugin as your linked number.\nMajors also have direct shortcuts: <code>/rank</code>, <code>/balance</code>, <code>/daily</code>, <code>/ai</code>…",
  whatsappCommands: "⚡ WhatsApp Commands",
  titleWelcomeBotnameControlName: "⚡ Welcome to {botName} Control, {name}!",
  telegramCommandDeckNexora: "Telegram command deck for your NEXORA WhatsApp multi-session fleet — up to <b>{maxExtraSessions} linked numbers</b>, each running the full NEXORA engine.",
  anyoneCanSelfPair: "Anyone can self-pair a number — it just has to be in the <b>support group</b> and following the <b>channel</b> first.",
  youBAdminB: "You are an <b>admin</b> here. Core commands:",
  coreCommands: "Core commands:",
  codePairLtNumber: "<code>/pair &lt;number&gt;</code> — link a WhatsApp number\n<code>/sessions</code> — fleet status\n<code>/help</code> — full command guide",
  bMajorWhatsappCommands2: "⚡ <b>Major WhatsApp commands</b> — admins run them right here: <code>/rank</code> · <code>/balance</code> · <code>/daily</code> · <code>/shop</code> · <code>/wiki &lt;topic&gt;</code> · <code>/play &lt;song&gt;</code> · <code>/ai &lt;prompt&gt;</code> · <code>/gacha</code> — same engine, same account",
  titleLinkWhatsappNumber: "📱 Link a WhatsApp number",
  usageCodePairXxxxxxxxx: "Usage: <code>/pair 233XXXXXXXXX</code> — include the country code, no + or spaces.",
  anyoneCanSelfPair2: "Anyone can self-pair — no admin approval. But the number must join <b>both</b> first:",
  adminsOnly: "Admins only.",
  running: "Running…",
  runningName: "Running .{name}…",
  privateChatOnlyTap: "🔒 Private chat only — tap this in our DM.",
  checkingBothAgain: "Checking both again…",
  loading: "Loading…",
  titleMajorWhatsappCommands: "⚡ Major WhatsApp Commands",
  everyLinkedNumberRuns: "Every linked number runs the full NEXORA engine — these are the headliners. Send them from the WhatsApp side as shown:",
  bCoreBCode: "<b>Core</b>\n<code>.menu</code> — the full 227-plugin command menu\n<code>.ping</code> — latency check\n<code>.alive</code> — heartbeat + uptime\n<code>.profile</code> — your NEXORA profile card",
  bEconomyAmpRpg: "<b>Economy &amp; RPG</b>\n<code>.balance</code> — coins &amp; bank\n<code>.daily</code> — daily reward claim\n<code>.work</code> — earn coins\n<code>.shop</code> — spend them\n<code>.slots</code> · <code>.duel</code> · <code>.gacha</code> — gamble &amp; PvP\n<code>.leaderboard</code> — global rankings",
  bMediaAmpInfo: "<b>Media &amp; Info</b>\n<code>.play &lt;song&gt;</code> — music download\n<code>.wiki &lt;topic&gt;</code> — rich Wikipedia cards\n<code>.sticker</code> — make stickers\n<code>.ai &lt;prompt&gt;</code> — the AI suite",
  footerAdminsTapRunType: "⚡ Admins: tap to run, or type /rank, /balance, /wiki &lt;topic&gt;, /ai &lt;prompt&gt;, /cmd &lt;any engine command&gt;. Full list: .menu on WhatsApp.",
  runRank: "⚡ Run .rank",
  runBalance: "💰 Run .balance",
  runDaily: "🎁 Run .daily",
  runLeaderboard: "🏆 Run .leaderboard",
  runMenu: "🧩 Run .menu",
  runProfile: "👤 Run .profile",
  privateChatOnlyOpen: "🔒 Private chat only — open me in a DM.",
  privateChatOnly: "🔒 Private chat only.",
  thatRequestNoLonger: "That request no longer exists.",
  approvalAlreadyBeingProcessed: "Approval is already being processed.",
  denied: "Denied.",
  approving: "Approving…",
  failedError: "Failed: {error}",
  headerNumber: "Number",
  headerName: "Name",
  headerStatus: "Status",
  headerSinceUtc: "Since UTC",
};

/** Persisted Telegram admin ids (beyond owner + env list). */
const ADMINS_FILE = path.resolve('database', 'telegram_admins.json');

const TELEGRAM_MAX_LEN = 4000; // hard cap is 4096 — leave headroom

/** Telegram-flavored bold differs from WA only in underscores — keep WA
 *  *bold* syntax; Telegram Markdown parses it identically. */
function clip(text) {
  const t = String(text || '');
  return t.length > TELEGRAM_MAX_LEN ? `${t.slice(0, TELEGRAM_MAX_LEN)}\n…(truncated)` : t;
}

function readAdmins() {
  try {
    if (!fs.existsSync(ADMINS_FILE)) return [];
    return JSON.parse(fs.readFileSync(ADMINS_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function writeAdmins(list) {
  try {
    fs.mkdirSync(path.dirname(ADMINS_FILE), { recursive: true });
    fs.writeFileSync(ADMINS_FILE, JSON.stringify(list, null, 2));
  } catch (err) {
    console.warn('[TG] could not persist telegram admins:', err.message || err);
  }
}

function isAdmin(user) {
  const id = String(user?.id ?? '');
  if (!id) return false;
  if (id === String(process.env.TELEGRAM_OWNER_ID ?? '')) return true;
  const envAdmins = (process.env.TELEGRAM_ADMIN_IDS || '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  if (envAdmins.includes(id)) return true;
  return readAdmins().includes(id);
}

function isOwner(user) {
  return String(user?.id ?? '') === String(process.env.TELEGRAM_OWNER_ID ?? '');
}

function normalizePhone(raw) {
  return String(raw || '').replace(/[^0-9]/g, '');
}

/** Simple per-user flood guard — the Telegram side of NEXORA's rate
 *  limiting. 6 pair commands / 60s per user. */
const pairAttempts = new Map();
function floodOk(userId) {
  const now = Date.now();
  const rec = pairAttempts.get(userId) || { n: 0, window: now };
  if (now - rec.window > 60_000) {
    pairAttempts.set(userId, { n: 1, window: now });
    return true;
  }
  rec.n += 1;
  if (rec.n > 6) return false;
  return true;
}

/** Per-phone pairing cooldown (60s): the same number can't be hammered
 *  from different accounts, and a failed attempt gets a fresh slot a
 *  minute later. The recheck BUTTON stays exempt — re-verification is
 *  the intended cheap retry. */
const PHONE_PAIR_COOLDOWN_MS = 60_000;
const phonePairLast = new Map();
// Prevent two Telegram admins from approving the same request concurrently.
const approvalInFlight = new Set();
function phoneCooldownOk(phone) {
  const last = phonePairLast.get(phone) || 0;
  return Date.now() - last >= PHONE_PAIR_COOLDOWN_MS;
}
function markPhonePair(phone) {
  phonePairLast.set(phone, Date.now());
  if (phonePairLast.size > 1000) {
    const cutoff = Date.now() - 10 * PHONE_PAIR_COOLDOWN_MS;
    for (const [k, v] of phonePairLast) if (v < cutoff) phonePairLast.delete(k);
  }
}

/** Private-chat-only policy: pairing codes, session lists and fleet
 *  controls must never land in a group chat. Warns once per chat (the
 *  warning itself is visible, so don't spam it on every attempt). */
function isPrivateChat(msg) {
  return msg?.chat?.type === 'private';
}
const publicChatWarned = new Set();
async function refusePublic(chatId) {
  if (publicChatWarned.has(chatId)) return;
  publicChatWarned.add(chatId);
  publicChatWarnedGuard();
  await sendRich(bot, chatId, {
    title: TEXT.titlePrivateChatOnly,
    sections: [
      { text: TEXT.pairingCodesSessionLists },
    ],
    keyboard: { inline_keyboard: [[{ text: TEXT.menu, callback_data: 'nav:menu' }]] },
  }).catch(() => {});
}
function publicChatWarnedGuard() {
  if (publicChatWarned.size > 200) publicChatWarned.clear();
}

  const gateButtons = (phone) => ({
    inline_keyboard: [
      [{ text: TEXT.joinSupportGroup, url: SUPPORT_GROUP_LINK }],
      [{ text: TEXT.followChannel, url: CHANNEL_LINK }],
      [{ text: TEXT.iJoinedBothCheck, callback_data: `recheck:${phone}` }],
    ],
  });
  const joinFollowRow = [
    { text: TEXT.joinSupportGroup, url: SUPPORT_GROUP_LINK },
    { text: TEXT.followChannel, url: CHANNEL_LINK },
  ];

  /**
   * Full self-service pairing flow behind the community gate. Shared by
   * /pair and the `recheck:` callback button. `editMessage` (optional)
   * reuses an existing status message instead of sending a new one.
   */
  async function runCommunityGate(chatId, phone, { from, editMessage } = {}) {
    const edit = (text, extra = {}) =>
      editMessage
        ? bot.editMessageText(text, { chat_id: chatId, message_id: editMessage.message_id, parse_mode: 'Markdown', ...extra })
        : bot.sendMessage(chatId, text, { parse_mode: 'Markdown', ...extra });

    let status = editMessage;
    if (!status) {
      status = await bot.sendMessage(chatId, fill(TEXT.checkingPhoneAgainstSupport, { phone }), { parse_mode: 'Markdown' });
    }

    let gate;
    try {
      gate = await verifyPairingGate(phone);
    } catch (err) {
      gate = { pass: null, note: err?.message || String(err) };
    }

    // Not through the gate — show the join/follow buttons and a recheck button
    if (gate.pass === false) {
      const missing = [];
      if (!gate.groupOk) missing.push('the support group');
      if (!gate.channelOk) missing.push('the channel');
      return edit(
        fill(TEXT.phoneIsnThroughCommunity, { phone, missing: (missing.join(' and ')) }),
        { reply_markup: gateButtons(phone) });
    }

    // Technical failure — degrade to the admin approval queue (gating intact)
    if (gate.pass === null) {
      try {
        const { req } = addPairRequest(phone, {
          dmJid: telegramJid(chatId),
          chatJid: telegramJid(chatId),
          name: from?.first_name || from?.username || 'unknown',
          requesterId: String(from?.id ?? ''),
        });
        await edit(
          fill(TEXT.couldnVerifyCommunityGate, { value: (gate.note || 'verification unavailable'), phone: (req.phone) }));
        await notifyAdminsOfRequest(req, from);
      } catch (err) {
        await edit(fill(TEXT.requestRejectedError, { error: (err.message || err) }));
      }
      return;
    }

    // Gate passed — pair directly, code delivered to THIS chat
    try {
      await pairSession(phone, { notifyJid: telegramJid(chatId), pairedBy: String(from?.id ?? '') });
      await edit(
        fill(TEXT.pairingChannelOpenPhone2, { phone, value: (gate.advisory ? '(Channel follow could not be confirmed — counted on trust.)\n\n' : '') }));
    } catch (err) {
      await edit(fill(TEXT.pairingFailedError, { error: (err.message || err) }));
    }
  }

/** Push a pairing-request card to every admin with Approve/Deny buttons.
 *  Used by the /pair fallback path when the community gate can't verify. */
async function notifyAdminsOfRequest(req, from) {
  const adminIds = new Set([
    String(process.env.TELEGRAM_OWNER_ID || ''),
    ...(process.env.TELEGRAM_ADMIN_IDS || '').split(',').map((s) => s.trim()),
    ...readAdmins(),
  ].filter(Boolean));
  const card = `📶 *PAIRING REQUEST*\n\nNumber: +${req.phone}\nRequested by: ${from?.first_name || from?.username || 'unknown'}\n\nApproving sends the pairing code to the requester's chat. Requests expire after ~15 minutes.`;
  const keyboard = {
    inline_keyboard: [[
      { text: TEXT.approve, callback_data: `papprove:${req.phone}` },
      { text: TEXT.deny, callback_data: `pdeny:${req.phone}` },
    ]],
  };
  for (const adminId of adminIds) {
    try { await bot.sendMessage(adminId, clip(card), { parse_mode: 'Markdown', reply_markup: keyboard }); } catch (_) {}
  }
}

/** The send function the bridge uses for all core notifications. */
async function tgSend(chatId, text, opts = {}) {
  if (!bot) throw new Error('telegram bot not started');
  await bot.sendMessage(chatId, clip(text), {
    parse_mode: opts.parseMode ? 'Markdown' : undefined,
  });
}

let bot = null;

/**
 * Boot the Telegram control panel. No-op when TELEGRAM_BOT_TOKEN is unset.
 */
export async function startTelegramBot() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.log('[TG] TELEGRAM_BOT_TOKEN not set — Telegram control panel disabled (WhatsApp side unaffected).');
    return null;
  }
  if (bot) return bot;

  const ownerId = String(process.env.TELEGRAM_OWNER_ID || '');
  if (!ownerId) {
    console.warn('[TG] TELEGRAM_OWNER_ID not set — owner-only Telegram commands will be unusable until configured.');
  }

  bot = new TelegramBot(token, { polling: true });
  // audit trail: every inbound message logs sender + chat id (owner onboarding + abuse tracing)
  bot.on('message', (msg) => console.log(`[TG] msg from ${msg?.from?.id} (@${msg?.from?.username ?? '-'}) chat ${msg?.chat?.id}`));
  attachBot(bot);
  registerTelegramSender(tgSend);
  if (ownerId) setTelegramOwnerChat(ownerId);

  bot.on('polling_error', (err) => {
    // node-telegram-bot-api retries polling automatically; log & move on.
    console.warn('[TG] polling error:', err?.code || err?.message || err);
  });

  const reply = (chatId, text, opts = {}) =>
    bot.sendMessage(chatId, clip(text), {
      parse_mode: opts.plain ? undefined : 'Markdown',
      ...(opts.keyboard ? { reply_markup: opts.keyboard } : {}),
    });

  const mainMenuKeyboard = (admin) => ({
    inline_keyboard: [
      [{ text: TEXT.sessions, callback_data: 'nav:sessions' }, { text: TEXT.pairNumber, callback_data: 'nav:pair' }],
      [{ text: TEXT.help, callback_data: 'nav:help' }, { text: TEXT.reloadFleet, callback_data: 'nav:reload' }],
      ...(admin ? [[{ text: TEXT.pairRequests, callback_data: 'nav:requests' }]] : []),
      [{ text: TEXT.contactDev, url: DEV_CONTACT.url }],
    ],
  });
  const backKeyboard = () => ({
    inline_keyboard: [[{ text: TEXT.menu, callback_data: 'nav:menu' }]],
  });
  const sessionsKeyboard = () => ({
    inline_keyboard: [
      [{ text: TEXT.refresh, callback_data: 'nav:sessions' }, { text: TEXT.menu, callback_data: 'nav:menu' }],
    ],
  });

  async function sendSessionsList(chatId, from) {
    const admin = from ? isAdmin(from) : true;
    const every = listSessions();
    // Non-admins only ever see sessions THEY linked (pairedBy binding) —
    // the full fleet roster (every phone number) is admin-only data.
    const all = admin ? every : every.filter((sn) => sn.pairedBy === String(from?.id ?? ''));
    if (!all.length) {
      return reply(chatId, admin ? TEXT.noLinkedSessionsYet : TEXT.noSessionsLinkedFrom, { keyboard: mainMenuKeyboard(false) });
    }
    const icon = (st) =>
      st === 'online' ? '🟢' :
      st === 'awaiting_code' ? '🔑' :
      st === 'reconnecting' ? '🔄' :
      st === 'starting' ? '⏳' : '🔴';
    const up = (ts) => ts ? new Date(ts).toISOString().slice(0, 16).replace('T', ' ') : '—';
    const rows = all.map((sn, i) => [
      String(i + 1),
      '+' + sn.phone,
      (sn.name || '—'),
      `${icon(sn.status)} ${sn.status}`,
      sn.connectedAt ? up(sn.connectedAt) : '—',
    ]);
    const notes = all
      .filter((sn) => sn.lastError && sn.status !== 'online')
      .map((sn) => `⚠️ +${sn.phone}: ${esc(sn.lastError)}`);
    await sendRich(bot, chatId, {
      title: admin ? fill(TEXT.titleLinkedSessionsCountMaxextrasessions, { count: (all.length), maxExtraSessions: (MAX_EXTRA_SESSIONS) }) : fill(TEXT.titleYourSessionsCount, { count: (all.length) }),
      sections: [
        { table: { headers: ['#', TEXT.headerNumber, TEXT.headerName, TEXT.headerStatus, TEXT.headerSinceUtc], rows } },
        ...(notes.length ? [{ text: notes.join('\n') }] : []),
      ],
      keyboard: sessionsKeyboard(),
    });
  }

  async function sendHelpGuide(chatId, admin) {
    const cmd = (syntax, desc) => `<code>${esc(syntax)}</code> — ${esc(desc)}`;
    return sendRich(bot, chatId, {
      title: fill(TEXT.titleBotnameTelegramCommandGuide, { botName: (config.botName) }),
      sections: [
        { heading: '🔑 Pairing', text:
          fill(TEXT.blockquoteLinesBlockquote, { lines: ([
            cmd('/pair 233XXXXXXXXX', 'link a number — self-service for everyone, no admin approval needed'),
            cmd('/pairapprove [number]', 'approve a pending request (admin)'),
            cmd('/pairdeny [number]', 'deny a pending request (admin)'),
            cmd('/pairrequests', 'request queue (admin)'),
            cmd('/unpair <number>', 'remove a linked session (admin)'),
          ].join('\n')) }) },
        { heading: '🚀 Fleet', text:
          fill(TEXT.blockquoteLinesBlockquote, { lines: ([
            cmd('/status', 'connection health of your linked sessions'),
            cmd('/restart [number]', 'reconnect your session (admins: any / all)'),
            cmd('/sessions', 'session list (admins see the fleet, you see yours)'),
            cmd('/reload', 'reconnect all saved sessions (admin)'),
            cmd('/logoutall', 'wipe the whole fleet (owner)'),
            cmd('/broadcast <text>', 'send to all groups of all sessions (owner)'),
          ].join('\n')) }) },
        { text: TEXT.bSafetyBPairing },
        { heading: '🛡 Admin', text:
          fill(TEXT.blockquoteLinesBlockquote, { lines: ([
            cmd('/addadmin <id>', 'grant admin (owner)'),
            cmd('/ping', 'latency check'),
          ].join('\n')) }) },
        { text: fill(TEXT.bCommunityGateB, { value: (esc(SUPPORT_GROUP_LINK)), value2: (esc(CHANNEL_LINK)) }) },
        { text: TEXT.bMajorWhatsappCommands },
      ],
      keyboard: mainMenuKeyboard(admin),
    });
  }

  // Dedicated slash commands for the majors + a generic /cmd runner.
  // They execute the REAL engine plugins as the main session's account,
  // with output routed natively to this chat. Non-admins are refused.
  const refuseNonAdmin = async (chatId) => {
    await sendRich(bot, chatId, {
      title: TEXT.titleAdminsOnly,
      sections: [
        { text: TEXT.engineCommandsRunAs },
      ],
      keyboard: { inline_keyboard: [joinFollowRow] },
    });
  };

  // Slash surface for majors: /rank, /balance, /wiki <topic>, /ai <prompt>, …
  const majorPattern = new RegExp(`^\\/(?:cmd|${MAJOR_COMMANDS.join('|')})(?:\\s+(.*))?$`, 'i');
  bot.onText(majorPattern, async (msg, match) => {
    const chatId = msg.chat.id;
    if (!isAdmin(msg.from)) return refuseNonAdmin(chatId);
    const invoked = (match[0].split(/\s+/)[0] || '').slice(1).toLowerCase();
    const name = invoked === 'cmd' ? 'cmd' : invoked;
    const rest = match[1] || '';
    const argList = rest.trim() ? rest.trim().split(/\s+/) : [];
    if (name === 'cmd') {
      const target = argList.shift();
      if (!target) {
        return sendRich(bot, chatId, {
          title: TEXT.titleRunAnyEngineCommand,
          sections: [
            { text: TEXT.usageCodeCmdLt },
          ],
          keyboard: { inline_keyboard: [joinFollowRow, [{ text: TEXT.whatsappCommands, callback_data: 'nav:cmds' }]] },
        });
      }
      const res = await runWhatsAppCommand(chatId, target, argList);
      if (res.message) return reply(chatId, res.message);
      return;
    }
    // .ai with no prompt / .wiki with no topic etc. get engine usage text
    const res = await runWhatsAppCommand(chatId, name, argList);
    if (res.message) return reply(chatId, res.message);
  });

  // The main bot number pairs ON DEMAND: no auto-looping code requests (which
  // WhatsApp flags as spam), just one code per command. The code arrives as
  // a direct delivery from the connection layer, seconds after this ack.
  bot.onText(/^\/maincode\b/, async (msg) => {
    const chatId = msg.chat.id;
    if (!isAdmin(msg.from)) return refuseNonAdmin(chatId);
    const res = await requestMainPairingCode();
    if (res.message) return reply(chatId, res.message);
  });

  // Tap-to-run buttons (wc:<name>) on the WhatsApp Commands card
  if (!bot._wcHandler) {
    bot._wcHandler = true;
  }

  bot.onText(/\/start/, async (msg) => {
    const name = msg.from?.first_name || 'there';
    const admin = isAdmin(msg.from);
    // One native photo card: banner + caption + inline menu, single message
    await sendRich(bot, msg.chat.id, {
      image: BANNER_PATH,
      title: fill(TEXT.titleWelcomeBotnameControlName, { botName: (config.botName), name }),
      sections: [
        { text: fill(TEXT.telegramCommandDeckNexora, { maxExtraSessions: (MAX_EXTRA_SESSIONS) }) },
        { text: TEXT.anyoneCanSelfPair },
        { text: admin ? TEXT.youBAdminB : TEXT.coreCommands },
        { text: TEXT.codePairLtNumber },
        { text: TEXT.bMajorWhatsappCommands2 },
      ],
      keyboard: {
        inline_keyboard: [
          joinFollowRow,
          [{ text: TEXT.whatsappCommands, callback_data: 'nav:cmds' }],
          ...mainMenuKeyboard(admin).inline_keyboard,
        ],
      },
    });
  });

  bot.onText(/\/help/, async (msg) => {
    await sendHelpGuide(msg.chat.id, isAdmin(msg.from));
  });

  bot.onText(/\/sessions|\/listpairs/, async (msg) => {
    if (!isPrivateChat(msg)) return refusePublic(msg.chat.id);
    await sendSessionsList(msg.chat.id, msg.from);
  });

  bot.onText(/\/status/, async (msg) => {
    if (!isPrivateChat(msg)) return refusePublic(msg.chat.id);
    await sendSessionsList(msg.chat.id, msg.from);
  });

  bot.onText(/\/restart(?:\s+(\S+))?/, async (msg, match) => {
    if (!isPrivateChat(msg)) return refusePublic(msg.chat.id);
    const chatId = msg.chat.id;
    const admin = isAdmin(msg.from);
    let phone = match?.[1] ? normalizePhone(match[1]) : null;

    const mine = listSessions().filter((sn) => sn.pairedBy === String(msg.from.id));
    if (!admin) {
      if (!phone) {
        if (mine.length === 1) phone = mine[0].phone;
        else if (mine.length > 1) {
          return reply(chatId, fill(TEXT.youHaveCountLinked, { count: (mine.length), value: (mine.map((sn) => `• \`/restart ${sn.phone}\` — ${sn.status}`).join('\n')) }));
        } else {
          return reply(chatId, TEXT.noSessionLinkedFrom);
        }
      } else if (!mine.some((sn) => sn.phone === phone)) {
        return reply(chatId, fill(TEXT.phoneIsnLinkedFrom, { phone }));
      }
    } else if (!phone) {
      const up = listSessions().filter((sn) => sn.status === 'online' || sn.status === 'reconnecting');
      if (!up.length) return reply(chatId, TEXT.noOnlineSessionsRestart);
      phone = null; // restart all below
      const status = await bot.sendMessage(chatId, fill(TEXT.restartingCountSession, { count: (up.length) }));
      const results = [];
      for (const sn of up) {
        try { await restartSession(sn.phone, { notifyJid: telegramJid(chatId) }); results.push(`✅ +${sn.phone}`); }
        catch (err) { results.push(`❌ +${sn.phone}: ${err.message || err}`); }
      }
      return bot.editMessageText(clip(results.join('\n')), { chat_id: chatId, message_id: status.message_id, parse_mode: 'Markdown' });
    }

    const status = await bot.sendMessage(chatId, fill(TEXT.restartingPhone, { phone }));
    try {
      await restartSession(phone, { notifyJid: telegramJid(chatId) });
      await bot.editMessageText(fill(TEXT.phoneReconnectingFromIts, { phone }), { chat_id: chatId, message_id: status.message_id, parse_mode: 'Markdown' });
    } catch (err) {
      await bot.editMessageText(fill(TEXT.restartFailedError, { error: (err.message || err) }), { chat_id: chatId, message_id: status.message_id, parse_mode: 'Markdown' });
    }
  });

  bot.onText(/\/pair(?:\s+(\S+))?/, async (msg, match) => {
    const chatId = msg.chat.id;
    // The pairing CODE lands in this chat — groups would expose it to
    // everyone. Private chat only, no exceptions.
    if (!isPrivateChat(msg)) return refusePublic(chatId);
    const raw = match?.[1];

    if (!raw) {
      return sendRich(bot, chatId, {
        title: TEXT.titleLinkWhatsappNumber,
        sections: [
          { text: TEXT.usageCodePairXxxxxxxxx },
          { text: TEXT.anyoneCanSelfPair2 },
        ],
        keyboard: { inline_keyboard: [joinFollowRow, [{ text: TEXT.help, callback_data: 'nav:help' }]] },
      });
    }

    const phone = normalizePhone(raw);
    if (phone.length < 7 || phone.length > 15) {
      return reply(chatId, TEXT.thatDoesnLookLike);
    }
    if (phone.startsWith('0')) {
      return reply(chatId, TEXT.dropLeadingUseCountry);
    }
    if (!floodOk(msg.from.id)) {
      return reply(chatId, TEXT.slowDownMomentToo);
    }
    if (!phoneCooldownOk(phone)) {
      return reply(chatId, fill(TEXT.aPairingAttemptPhone, { phone }));
    }
    markPhonePair(phone);

    const activeCount = listSessions().filter((s) => s.active || s.status === 'awaiting_code').length;
    if (activeCount >= MAX_EXTRA_SESSIONS) {
      return reply(chatId, fill(TEXT.fleetFullMaxextrasessionsMaxextrasessions, { maxExtraSessions: (MAX_EXTRA_SESSIONS) }));
    }

    if (isAdmin(msg.from)) {
      const status = await bot.sendMessage(chatId, fill(TEXT.openingPairingChannelPhone, { phone }), { parse_mode: 'Markdown' });
      try {
        await pairSession(phone, { notifyJid: telegramJid(chatId), pairedBy: String(msg.from.id) });
        await bot.editMessageText(
          fill(TEXT.pairingChannelOpenPhone, { phone }),
          { chat_id: chatId, message_id: status.message_id, parse_mode: 'Markdown' }
        );
      } catch (err) {
        await bot.editMessageText(fill(TEXT.pairingFailedError, { error: (err.message || err) }),
          { chat_id: chatId, message_id: status.message_id, parse_mode: 'Markdown' });
      }
      return;
    }

    // No admin approval needed — the WhatsApp number must be in the support
    // group AND following the channel first. Admin approval queue is only
    // the fallback when verification is technically impossible.
    await runCommunityGate(chatId, phone, { from: msg.from });
  });

  bot.onText(/\/pairrequests/, async (msg) => {
    if (!isPrivateChat(msg)) return refusePublic(msg.chat.id);
    if (!isAdmin(msg.from)) return reply(msg.chat.id, TEXT.adminOnly);
    const all = getPairRequests();
    if (!all.length) return reply(msg.chat.id, TEXT.noPendingPairingRequests);
    const lines = all.map((r, i) => `${i + 1}. +${r.phone} — ${r.name || 'unknown'} • filed ${new Date(r.ts).toISOString().slice(11, 16)} UTC`);
    await reply(msg.chat.id,
      fill(TEXT.pendingPairingRequestsCount, { count: (all.length), lines: (lines.join('\n')) }));
  });

  bot.onText(/\/pairapprove(?:\s+(\S+))?/, (msg, match) => handleApproval(msg, match, true));
  bot.onText(/\/pairdeny(?:\s+(\S+))?/, (msg, match) => handleApproval(msg, match, false));

  async function handleApproval(msg, match, approve) {
    if (!isPrivateChat(msg)) return refusePublic(msg.chat.id);
    if (!isAdmin(msg.from)) return reply(msg.chat.id, TEXT.adminOnly);
    const chatId = msg.chat.id;

    let req = null;
    if (match?.[1]) {
      req = peekPairRequest(normalizePhone(match[1]));
      if (!req) return reply(chatId, TEXT.noPendingRequestNumber);
    } else {
      const all = getPairRequests();
      if (all.length === 1) req = all[0];
      else if (all.length === 0) return reply(chatId, TEXT.noPendingPairingRequests);
      else return reply(chatId, fill(TEXT.severalRequestsPendingPick, { value: (all.map((r) => `\n/pair${approve ? 'approve' : 'deny'} ${r.phone}`).join('')) }));
    }

    if (!approve) {
      removePairRequest(req.phone);
      await notifyRequester(req.dmJid, `🚫 Your pairing request for *+${req.phone}* was denied.`);
      return reply(chatId, fill(TEXT.deniedRequestPhone, { phone: (req.phone) }));
    }

    if (approvalInFlight.has(req.phone)) {
      return reply(chatId, fill(TEXT.pairingApprovalPhoneAlready, { phone: (req.phone) }));
    }

    const status = await bot.sendMessage(chatId, fill(TEXT.approvingPhone, { phone: (req.phone) }));
    approvalInFlight.add(req.phone);
    try {
      await pairSession(req.phone, { notifyJid: req.dmJid, pairedBy: req.requesterId || null });
      removePairRequest(req.phone);
      await bot.editMessageText(fill(TEXT.approvedPairingChannelOpen, { phone: (req.phone) }),
        { chat_id: chatId, message_id: status.message_id, parse_mode: 'Markdown' });
      await notifyRequester(req.dmJid, `✅ *Your pairing request for +${req.phone} was APPROVED!* The code arrives next — enter it within a couple of minutes.`);
    } catch (err) {
      await bot.editMessageText(fill(TEXT.pairingFailedAfterApproval, { error: (err.message || err), phone: (req.phone) }),
        { chat_id: chatId, message_id: status.message_id, parse_mode: 'Markdown' });
    } finally {
      approvalInFlight.delete(req.phone);
    }
  }

  async function notifyRequester(dmJid, text) {
    if (!dmJid) return;
    if (String(dmJid).startsWith('tg:')) {
      await sendToTelegramChat(String(dmJid).slice(3), text, { parseMode: 'Markdown' });
    } else {
      // WA-originated request — the code/notification path is handled by
      // the core (notifyMain via the WhatsApp socket). Nothing to do here.
    }
  }

  bot.on('callback_query', async (query) => {
    const data = query.data || '';

    // Rows of interactive cards translated by the commander proxy carry a
    // pending-action id instead of the full command (callback_data is capped
    // at 64 bytes). Run the parked engine command with its arguments.
    if (data.startsWith('wcr:')) {
      const chatId = query.message?.chat?.id;
      const id = data.slice(4);
      if (!chatId) return bot.answerCallbackQuery(query.id);
      if (!isAdmin(query.from)) return bot.answerCallbackQuery(query.id, { text: TEXT.adminsOnly });
      await bot.answerCallbackQuery(query.id, { text: TEXT.running });
      const res = await runPendingAction(chatId, id);
      if (res.message) return bot.sendMessage(chatId, res.message, { parse_mode: 'Markdown' });
      return;
    }

    if (data.startsWith('wc:')) {
      const chatId = query.message?.chat?.id;
      const name = data.slice(3);
      if (!chatId) return bot.answerCallbackQuery(query.id);
      if (!isAdmin(query.from)) return bot.answerCallbackQuery(query.id, { text: TEXT.adminsOnly });
      await bot.answerCallbackQuery(query.id, { text: fill(TEXT.runningName, { name }) });
      const res = await runWhatsAppCommand(chatId, name, []);
      if (res.message) return bot.sendMessage(chatId, res.message, { parse_mode: 'Markdown' });
      return;
    }

    if (data.startsWith('recheck:')) {
      const phone = normalizePhone(data.slice(8));
      const chatId = query.message?.chat?.id;
      if (!chatId || !phone) return bot.answerCallbackQuery(query.id);
      if (query.message?.chat?.type !== 'private') return bot.answerCallbackQuery(query.id, { text: TEXT.privateChatOnlyTap });
      await bot.answerCallbackQuery(query.id, { text: TEXT.checkingBothAgain });
      return runCommunityGate(chatId, phone, { from: query.from, editMessage: query.message });
    }

    if (data.startsWith('nav:')) {
      const chatId = query.message?.chat?.id;
      const admin = isAdmin(query.from);
      const nav = data.slice(4);
      if (!chatId) return bot.answerCallbackQuery(query.id);
      await bot.answerCallbackQuery(query.id, { text: TEXT.loading });
      if (nav === 'cmds') {
        await sendRich(bot, chatId, {
          title: TEXT.titleMajorWhatsappCommands,
          sections: [
            { text: TEXT.everyLinkedNumberRuns },
            { text: TEXT.bCoreBCode },
            { text: TEXT.bEconomyAmpRpg },
            { text: TEXT.bMediaAmpInfo },
          ],
          footer: TEXT.footerAdminsTapRunType,
          keyboard: { inline_keyboard: [
            joinFollowRow,
            [{ text: TEXT.runRank, callback_data: 'wc:rank' }, { text: TEXT.runBalance, callback_data: 'wc:balance' }],
            [{ text: TEXT.runDaily, callback_data: 'wc:daily' }, { text: TEXT.runLeaderboard, callback_data: 'wc:leaderboard' }],
            [{ text: TEXT.runMenu, callback_data: 'wc:menu' }, { text: TEXT.runProfile, callback_data: 'wc:profile' }],
            [{ text: TEXT.menu, callback_data: 'nav:menu' }],
          ] },
        });
        return;
      }
      if (nav === 'sessions') {
        if (query.message?.chat?.type !== 'private') {
          return bot.answerCallbackQuery(query.id, { text: TEXT.privateChatOnlyOpen });
        }
        return sendSessionsList(chatId, query.from);
      }
      if (nav === 'help') return sendHelpGuide(chatId, admin);
      if (nav === 'menu') {
        return bot.sendMessage(chatId,
          fill(TEXT.botnameControlMainMenu, { botName: (config.botName) }),
          { parse_mode: 'Markdown', reply_markup: mainMenuKeyboard(admin) });
      }
      if (nav === 'pair') {
        return bot.sendMessage(chatId,
          admin ? TEXT.pairNumberSendPair : TEXT.pairNumberSendPair2,
          { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [joinFollowRow, [{ text: TEXT.menu, callback_data: 'nav:menu' }]] } });
      }
      if (nav === 'reload' || nav === 'requests') {
        if (!admin) return bot.answerCallbackQuery(query.id, { text: TEXT.adminsOnly });
        if (nav === 'reload') {
          const status = await bot.sendMessage(chatId, TEXT.reconnectingAllSavedSessions);
          await resumeExtraSessions();
          return bot.editMessageText(TEXT.savedSessionsReconnectingCheck,
            { chat_id: chatId, message_id: status.message_id, parse_mode: 'Markdown' });
        }
        const all = getPairRequests();
        if (!all.length) return bot.sendMessage(chatId, TEXT.noPendingPairingRequests, { reply_markup: backKeyboard() });
        const lines = all.map((r, i) => `${i + 1}. +${r.phone} — ${r.name || 'unknown'} • filed ${new Date(r.ts).toISOString().slice(11, 16)} UTC`);
        return bot.sendMessage(chatId,
          fill(TEXT.pendingPairingRequestsCount, { count: (all.length), lines: (lines.join('\n')) }),
          { parse_mode: 'Markdown', reply_markup: backKeyboard() });
      }
      return bot.answerCallbackQuery(query.id);
    }

    if (!isAdmin(query.from)) {
      return bot.answerCallbackQuery(query.id, { text: TEXT.adminsOnly });
    }
    if (query.message?.chat?.type !== 'private') {
      return bot.answerCallbackQuery(query.id, { text: TEXT.privateChatOnly });
    }
    const approve = data.startsWith('papprove:');
    const deny = data.startsWith('pdeny:');
    if (!approve && !deny) return bot.answerCallbackQuery(query.id);
    const phone = normalizePhone(data.split(':')[1]);
    const req = peekPairRequest(phone);
    if (!req) {
      await bot.answerCallbackQuery(query.id, { text: TEXT.thatRequestNoLonger });
      return bot.editMessageText(fill(TEXT.errorNobodyActedTime, { error: (query.message?.text || 'Request') }), {
        chat_id: query.message?.chat?.id,
        message_id: query.message?.message_id,
        parse_mode: 'Markdown',
      }).catch(() => {});
    }

    if (deny) {
      if (approvalInFlight.has(req.phone)) {
        await bot.answerCallbackQuery(query.id, { text: TEXT.approvalAlreadyBeingProcessed });
        return;
      }
      removePairRequest(req.phone);
      await notifyRequester(req.dmJid, `🚫 Your pairing request for *+${req.phone}* was denied.`);
      await bot.answerCallbackQuery(query.id, { text: TEXT.denied });
      return bot.editMessageText(fill(TEXT.pairingRequestPhoneDenied, { phone: (req.phone) }), {
        chat_id: query.message.chat.id,
        message_id: query.message.message_id,
        parse_mode: 'Markdown',
      }).catch(() => {});
    }

    if (approvalInFlight.has(req.phone)) {
      return bot.answerCallbackQuery(query.id, { text: TEXT.approvalAlreadyBeingProcessed });
    }

    await bot.answerCallbackQuery(query.id, { text: TEXT.approving });
    approvalInFlight.add(req.phone);
    try {
      await pairSession(req.phone, { notifyJid: req.dmJid, pairedBy: req.requesterId || null });
      removePairRequest(req.phone);
      await notifyRequester(req.dmJid, `✅ *Your pairing request for +${req.phone} was APPROVED!* The code arrives next — enter it within a couple of minutes.`);
      await bot.editMessageText(fill(TEXT.pairingRequestPhoneApproved, { phone: (req.phone) }), {
        chat_id: query.message.chat.id,
        message_id: query.message.message_id,
        parse_mode: 'Markdown',
      }).catch(() => {});
    } catch (err) {
      await bot.answerCallbackQuery(query.id, { text: fill(TEXT.failedError, { error: (err.message || err) }) });
    } finally {
      approvalInFlight.delete(req.phone);
    }
  });

  bot.onText(/\/unpair(?:\s+(\S+))?/, async (msg, match) => {
    if (!isPrivateChat(msg)) return refusePublic(msg.chat.id);
    if (!isAdmin(msg.from)) return reply(msg.chat.id, TEXT.adminOnly);
    if (!match?.[1]) return reply(msg.chat.id, TEXT.usageUnpairNumber);
    try {
      const res = await removeSession(match[1]);
      await reply(msg.chat.id, fill(TEXT.phoneUnpairedLoggedOut, { phone: (res.phone) }));
    } catch (err) {
      await reply(msg.chat.id, fill(TEXT.error, { error: (err.message || err) }));
    }
  });

  bot.onText(/\/logoutall/, async (msg) => {
    if (!isPrivateChat(msg)) return refusePublic(msg.chat.id);
    if (!isOwner(msg.from)) return reply(msg.chat.id, TEXT.ownerOnly);
    const status = await bot.sendMessage(msg.chat.id, TEXT.loggingOutEveryPaired);
    const results = await removeAllSessions();
    const ok = results.filter((r) => r.ok).length;
    const failed = results.filter((r) => !r.ok)
      .map((r) => `+${r.phone}: ${r.error}`).join('\n') || 'none';
    await bot.editMessageText(
      fill(TEXT.fleetWipedOkSession, { ok, value: (failed !== 'none' ? `⚠️ Failures:\n${failed}` : '') }),
      { chat_id: msg.chat.id, message_id: status.message_id, parse_mode: 'Markdown' });
  });

  bot.onText(/\/reload/, async (msg) => {
    if (!isPrivateChat(msg)) return refusePublic(msg.chat.id);
    if (!isAdmin(msg.from)) return reply(msg.chat.id, TEXT.adminOnly);
    const status = await bot.sendMessage(msg.chat.id, TEXT.reconnectingAllSavedSessions);
    await resumeExtraSessions();
    await bot.editMessageText(TEXT.savedSessionsReconnectingCheck2,
      { chat_id: msg.chat.id, message_id: status.message_id, parse_mode: 'Markdown' });
  });

  bot.onText(/\/broadcast(?:\s+([\s\S]+))?/, async (msg, match) => {
    if (!isPrivateChat(msg)) return refusePublic(msg.chat.id);
    if (!isOwner(msg.from)) return reply(msg.chat.id, TEXT.ownerOnly);
    const text = match?.[1]?.trim();
    if (!text) return reply(msg.chat.id, TEXT.usageBroadcastMessageSends);
    const sockets = activeSessionSockets();
    if (!sockets.length) return reply(msg.chat.id, TEXT.noOnlineSessionsBroadcast);

    const status = await bot.sendMessage(msg.chat.id, fill(TEXT.broadcastingCountSession, { count: (sockets.length) }));
    let totalSent = 0;
    const failures = [];
    for (const { phone, sock } of sockets) {
      try {
        const chats = await sock.groupFetchAllParticipating();
        for (const g of Object.keys(chats)) {
          try {
            await sock.sendMessage(g, { text });
            totalSent += 1;
          } catch (err) {
            failures.push(`+${phone} → group ${g.split('@')[0]}: ${err.message || err}`);
          }
          await new Promise((r) => setTimeout(r, 600));
        }
      } catch (err) {
        failures.push(`+${phone} (group list failed): ${err.message || err}`);
      }
    }
    const failBlock = failures.length ? `\n\n⚠️ *${failures.length} failure(s):*\n${failures.slice(0, 10).join('\n')}${failures.length > 10 ? `\n…+${failures.length - 10} more` : ''}` : '';
    await bot.editMessageText(clip(fill(TEXT.broadcastCompleteTotalsentGroup, { totalSent, failBlock })),
      { chat_id: msg.chat.id, message_id: status.message_id, parse_mode: 'Markdown' });
  });

  bot.onText(/\/addadmin(?:\s+(\S+))?/, async (msg, match) => {
    if (!isPrivateChat(msg)) return refusePublic(msg.chat.id);
    if (!isOwner(msg.from)) return reply(msg.chat.id, TEXT.ownerOnly);
    const id = match?.[1]?.replace(/[^0-9]/g, '');
    if (!id) return reply(msg.chat.id, TEXT.usageAddadminTelegramUser);
    const admins = readAdmins();
    if (!admins.includes(id)) {
      admins.push(id);
      writeAdmins(admins);
    }
    await reply(msg.chat.id, fill(TEXT.adminAddedId, { id }));
  });

  console.log(`[TG] Telegram control panel started (NEXORA fleet up to ${MAX_EXTRA_SESSIONS} sessions).`);
  return bot;
}
