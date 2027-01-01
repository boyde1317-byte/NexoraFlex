import { resolveDisplayIdentity, mentionChip } from '../lib/identity.js';
import { findViewOnceMedia, isViewOnceMessage } from '../lib/viewOnce.js';
import { config } from '../../config/index.js';
import { client } from '../core/client.js';
import { findCustomCommand } from '../plugins/group/customcmd.js';
import { handleHorrorReply } from '../plugins/fun/horror.js';
import { db } from '../database/db.js';
import { getPrefixSettings, parseCommandInput } from '../lib/store.js';
import { commandCost, chargeCoins, refundCoins, EARN_HINT } from '../economy/spending.js';
import { serialize, resolvePhoneJid } from '../core/serializer.js';
import { checkStickerCommand } from '../lib/stickers.js';
import { MASS_MENTION_THRESHOLD } from '../plugins/group/antitag.js';
import { formatDuration } from '../lib/text.js';
import { trackActivity } from '../lib/runtime.js';
import {
  grantXp,
  canGainMessageXp,
  randomMessageXp,
  rankBadge,
  progressBar,
  getLevelProgress,
} from '../economy/leveling.js';
import { getDisplayName } from '../lib/text.js';
import { getChatLanguage, getLocalizedResponse } from '../lib/i18n.js';
import { strings, fill } from '../../config/strings.js';
import { maybeBadgeReaction } from '../lib/badgeRealtime.js';

// Edit text here
const TEXT = {
  levelUpBody: '🍻 _{name} leveled up',
  levelUpCaption: '✦ *LEVEL UP*\n\n👤 {name}\n🏅 Level {level} · {badge}\n🪙 +{bonus} coins',
  levelUpFooter: 'Tap to view the full profile • © {botName}',
  viewProfile: 'View Profile',
  levelUpFallback: '🎉 _{user} hit level {level}!_',
  viewOnceRescued: '👁️ *View-once rescued* — from {user}',
  viewOnceFailed: '👁️ *View-once from {user}* could not be saved ({error}). Type: {type}',
  warningRemoved: ' You have been removed.',
  cannotRemove: '⚠️ Cannot remove {user} — I am not a group admin. Warnings kept.',
  antitagWarning: '🚫 {user}, mass-mentioning {count} members at once is not allowed!\n⚠️ Warning {warns}/{maxWarns}.',
  antiSticker: 'stickers are not allowed in this group!',
  antiFlood: 'flooding the group! Slow down.',
  antiBotName: 'bot display name detected ("{name}").',
  antiBotBehavior: 'bot behavior detected ({reasons}). Human? Ask an admin to whitelist you.',
  antiBannedWord: 'banned words are not allowed in this group!',
  runCommand: '🧧 Run {prefix}{suggestion}',
  viewHelp: '🉐️ View Help',
  relax: 'Relax 🍺',
  execErrorHelp: '\n\n_Type `{prefix}help {command}` for usage info, or try again._',
};
import { rememberLocale } from '../lib/countryLanguage.js';
import { strikeAndKick, isExempt, snitchRemember } from '../lib/guard.js';
import { trackSpam, resetSpam, enforceSpam } from '../lib/antispam.js';

// Smart-antispam exemptions: owner, this bot, linked sessions, and the
// shared antibot whitelist. Group admins are NOT exempt (moonson's rule:
// a spamming admin still gets kicked). sessionManager imports this
// handler, so linked phones are loaded dynamically to avoid a cycle.
async function spamExempt(m, sender, sock, whitelist = []) {
  if (m.fromMe || await m.isOwner) return true;
  if (whitelist.includes(sender)) return true;
  const num = String(sender).split('@')[0].split(':')[0];
  const self = String(sock.user?.id || '').split('@')[0].split(':')[0];
  if (num && num === self) return true;
  try {
    const { getLinkedBotPhones } = await import('../core/sessionManager.js');
    return getLinkedBotPhones().includes(num);
  } catch (_) {
    return false;
  }
}
import { rememberRetrievableMessage } from '../lib/retrieveStore.js';

// Compiled antiword patterns, keyed by the raw banned word. Bounded at
// 500 entries; word lists changing just evicts to the back of the Map.
const antiwordCache = new Map();
function antiwordRe(word) {
  let re = antiwordCache.get(word);
  if (!re) {
    const esc = String(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    re = new RegExp(`(^|[^\\p{L}])${esc}([^\\p{L}]|$)`, 'iu');
    if (antiwordCache.size >= 500) antiwordCache.delete(antiwordCache.keys().next().value);
    antiwordCache.set(word, re);
  }
  return re;
}
import { isBotName, isMenuWall, trackForeignCommand, resetBotTracker } from '../lib/guard.js';
import { rememberDevice } from '../lib/socket.js';
import { downloadMediaMessage } from 'baileys';
import { getRandomResponse } from '../nexora-messages.js';
import { suggestCommand } from '../lib/text.js';
import { toSmallcaps } from '../lib/text.js';
import { actionCard, mixedCard } from '../lib/interactiveKit.js';
import { buildFakeEventInviteQuote } from '../lib/waUtils.js';
import { connectionMonitor } from '../core/connectionMonitor.js';
import { isUrl } from '../lib/downloader.js';
import { evaluateGroupRules } from '../lib/ai.js';
import { getBotScope, getCooldownScope } from '../lib/socket.js';
import { canAutoReplyInGroup, isAddressedToBot } from '../lib/ai.js';
import {
  getActiveAiSession,
  clearAiSession,
  getAiSessionForSender,
  touchAiSession,
} from '../lib/ai.js';

// ── Hoisted regexes (compiled once, not on every message) ─────────────────────
// Anti-link pattern: matches URLs and known social/messaging platform links.
// Requires either a protocol (http/https), a www. prefix, OR a domain with a
// path segment after the TLD. This prevents false positives on normal text
// like "hello.world" or "version 1.2" or "awesome.io" while still catching
// real links like "example.com/page", "t.me/groupname", "bit.ly/abc".
const LINK_RE = /https?:\/\/\S+|www\.\S+|\b[a-z0-9-]+\.(?:com|net|org|io|gg|me|be|ly|app|dev|co|xyz|info|biz|tv|fm|sh)\/\S+/i;

/**
 * Automatic media downloads are intentionally limited to a message that is
 * only one public URL. This avoids stealing links from normal conversation,
 * commands, AI prompts, and messages containing several unrelated links.
 */
function standaloneDownloadUrl(body) {
  const text = String(body || '').trim();
  if (!text || /\s/.test(text) || !isUrl(text)) return null;
  return text;
}

/**
* Passive XP-from-activity: every real, non-command, non-bot message earns
* the sender a small random amount of XP, gated by a per-user/per-chat
* cooldown so a spam burst can't be farmed for levels. Runs for every
* message (including ones that also happen to be commands) since the
* user is still "active" either way.
*/
export async function awardMessageXp(m, sock) {
  try {
    if (m.fromMe || m.from === 'status@broadcast') return;
    const userData = db.getUser(m.sender);
    if (userData?.banned) return;
    if (!canGainMessageXp(client, m.sender, m.from)) return;

    // Heatmap tally — same "real message" definition as passive XP
    trackActivity(m.from, m.sender);

    const result = grantXp(db, m.sender, { xp: randomMessageXp() });
    if (!result.leveledUp) return;

    // Celebratory coin bonus on top of the xp itself — leveling up from
    // chat activity should feel as rewarding as claiming `!daily`.
    // Granted BEFORE the announcement gate: silencing the card never
    // costs the user their coins.
    const coinBonus = result.levelsGained * config.xp.levelUpCoinBonus;
    const bonusResult = coinBonus > 0 ? grantXp(db, m.sender, { coins: coinBonus }) : result;

    // Level-up ANNOUNCEMENT gate — only the card is suppressible.
    // Precedence: per-group flag > global db flag > XP_ANNOUNCE env default.
    const groupFlag = m.isGroup ? db.getGroup(m.from).levelUp : undefined;
    const globalFlag = db.getSettings().levelUpAnnounce;
    const announce =
      groupFlag !== undefined
        ? groupFlag
        : globalFlag !== undefined
          ? globalFlag
          : config.xp.levelUpAnnounce;
    if (!announce) return;

    const progress = getLevelProgress(bonusResult.after.xp);
    const bar = progressBar(progress.xpIntoLevel, progress.nextLevelXp - progress.currentLevelXp, 10);
    const lvlId = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null).catch(() => null);
    const rawName = m.pushName || lvlId?.username || lvlId?.label || 'member';
    const name = String(rawName).replace(/^@/, '').trim() || 'member';
    const level = bonusResult.after.level;
    const badge = rankBadge(bonusResult.after.level);

    // ── Level-up card — compact native celebration, not an ASCII wall ──
    // Group feedback on the old box announcement was that it looked like
    // spam ("trash"). This is now one small card: the user's own profile
    // picture as the header image, four short lines, one button. Plain
    // fallback is 2 lines with a real mention.
    let ppUrl = null;
    try { ppUrl = await sock.profilePictureUrl(m.sender, 'image'); } catch (_) {}

    const bodyLines = [
      fill(TEXT.levelUpBody, { name }),
    ];
    // Fork quirk: the native-flow header title only renders when header media
    // is attached. Without a profile picture the 🎉 line must live in the body.
    if (!ppUrl) bodyLines.unshift(`🎉 ${toSmallcaps(strings.economy.levelUpTitle)}`, '');

    // ── Rendered card image first, rich card second, plain text last ──
    try {
      const { renderLevelUpCard } = await import('../lib/cardEngine.js');
      const cardBuf = await renderLevelUpCard({
        name, avatarUrl: ppUrl, level, rankBadge: badge, coinBonus,
      });
      const sentCard = await mixedCard(sock, m.from, {
        text: '\u200b',
        image: cardBuf,
        footer: 'Λ NEXORA ALPHA',
      }, [
        { kind: 'action', label: `👤 ${toSmallcaps(TEXT.viewProfile)}`, cmd: `${config.prefix?.[0] || '.'}profile` },
        { kind: 'action', label: '🏆 Leaderboard', cmd: `${config.prefix?.[0] || '.'}leaderboard` },
      ], { quoted: m, rawQuoted: buildFakeEventInviteQuote({ title: `✦ LEVEL ${level}`, caption: name }) });
      if (sentCard) return;
      await sock.sendMessage(m.from, { image: cardBuf }, { quoted: m });
      return;
    } catch (err) {
      console.warn('[XP] level-up image card failed, falling back:', err.message);
    }

    try {
      const { default: capabilities } = await import('../core/capabilities.js');
      if (!capabilities.nativeFlow) throw new Error('native flow disabled');
      const sent = await mixedCard(sock, m.from, {
        text:     bodyLines.join('\n'),
        // title renders above the header image — only meaningful with media
        ...(ppUrl ? {
          title: `🎉 ${toSmallcaps(strings.economy.levelUpTitle)}`,
          image: { url: ppUrl },
        } : {}),
        footer: toSmallcaps(fill(TEXT.levelUpFooter, { botName: config.botName })),
      }, [
        { kind: 'action', label: `👤 ${toSmallcaps(TEXT.viewProfile)}`, cmd: `${config.prefix?.[0] || '.'}profile` },
      ], { quoted: m });
      if (sent) return;
    } catch (err) {
      console.warn('[XP] level-up card failed, plain fallback:', err.message);
    }

    const levelId = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null);
    const levelChip = levelId.number ? `@${levelId.number}` : levelId.label;
    await m.reply(
      fill(TEXT.levelUpFallback, { user: levelChip, level }),
      { mentions: [m.sender] }
    );
  } catch (err) {
    console.error('[XP] Failed to award message xp:', err.message || err);
  }
}

/**
* Main incoming message handler — full command pipeline.
*/
/**
 * Anti-view-once rescue: download a view-once message's media and repost it
 * with a "saved" caption, so the content survives the tap-to-view expiry.
 * Falls back to a text notice when the media can't be re-downloaded.
 */
async function handleViewOnceRescue(rawMessage, sock, jid, sender) {
  // Shared detector (src/lib/viewOnce.js): knows viewOnceMessageV2Extension and
  // does not take Object.keys()[0] as the content type, so it also sees through
  // the messageContextInfo key that leads every real view-once payload.
  const found = findViewOnceMedia(rawMessage.message || {});
  if (!found || !found.isViewOnce) return;
  const type = found.type;
  const inner = found.msg;
  const isGroupChat = String(jid || '').endsWith('@g.us');
  const voId = await resolveDisplayIdentity(sock, sender, isGroupChat ? jid : null);
  const voChip = voId.number ? `@${voId.number}` : voId.label;
  const caption = fill(TEXT.viewOnceRescued, { user: voChip });
  const mentions = [voId.phoneJid || sender];

  try {
    const buffer = await downloadMediaMessage(rawMessage, 'buffer', {});
    if (!buffer?.length) throw new Error('empty media buffer');

    const payload = { mentions };
    if (type === 'imageMessage')   Object.assign(payload, { image: buffer, caption, mimetype: inner?.mimetype || 'image/jpeg' });
    else if (type === 'videoMessage') Object.assign(payload, { video: buffer, caption, mimetype: inner?.mimetype || 'video/mp4', gifPlayback: !!inner?.gifPlayback });
    else if (type === 'audioMessage' || type === 'pttMessage') Object.assign(payload, { audio: buffer, ptt: true, mimetype: inner?.mimetype || 'audio/ogg; codecs=opus' });
    else if (type === 'stickerMessage') Object.assign(payload, { sticker: buffer });
    else if (type === 'documentMessage') Object.assign(payload, { document: buffer, fileName: inner?.fileName || 'view-once', mimetype: inner?.mimetype });
    else throw new Error(`unsupported view-once type: ${type}`);

    await sock.sendMessage(jid, payload);
  } catch (err) {
    await sock.sendMessage(jid, {
      text: fill(TEXT.viewOnceFailed, { user: voChip, error: err.message, type }),
      mentions,
    }).catch(() => {});
  }
}

// ── Production rate limiting ────────────────────────────────────────────────
// The middleware rateLimiter only guards the executePipeline path;
// handleMessage (the runtime entry) had NO global ceiling — an attacker
// could fire dozens of *different* commands per second and only ever hit
// per-command cooldowns. These sliding windows cap total command volume
// per user and per chat. Keys include the bot scope so extra sessions do not
// throttle one another. Owners are exempt.
const RATE_LIMIT_STORE = new Map(); // key -> timestamps[]
const RATE_MAX_USER = 10;   // cmds per window, per user
const RATE_MAX_CHAT = 20;   // cmds per window, per chat
const RATE_WINDOW = 10000;  // ms

// Default per-command cooldown when a plugin does not set its own.
// The configured value lives at rateLimit.cooldownMs (COMMAND_COOLDOWN,
// default 1500ms). There is no top-level config.cooldownTime — reading it
// returns undefined and silently disables the cooldown, which is what
// used to happen here. Used by both the typed-command guard and the
// sticker-shortcut guard below; keep them on this one value.
const DEFAULT_COOLDOWN_MS = config.rateLimit?.cooldownMs ?? 3000;

function checkRateLimit(key, max) {
  const now = Date.now();
  const stamps = (RATE_LIMIT_STORE.get(key) || []).filter(t => now - t < RATE_WINDOW);
  if (stamps.length >= max) return false;
  stamps.push(now);
  RATE_LIMIT_STORE.set(key, stamps);
  // Prune stale keys so the store can't grow forever
  if (RATE_LIMIT_STORE.size > 1000) {
    for (const [k, arr] of RATE_LIMIT_STORE) {
      if (!arr.length || now - arr[arr.length - 1] > RATE_WINDOW) RATE_LIMIT_STORE.delete(k);
    }
  }
  return true;
}

export async function handleMessage(rawMessage, sock) {
try {
  // Fast-path: skip messages with no content or no destination
  if (!rawMessage?.message) return;
  if (!rawMessage?.key?.remoteJid) return;

  // Skip protocol messages immediately (key rotations, receipts, etc.)
  if (rawMessage.message.protocolMessage) return;
  if (rawMessage.message.senderKeyDistributionMessage) return;

  // Broadcast surfaces (statuses, channels) are never command surfaces —
  // critical now that extra sessions process their own account's messages.
  const entryJid = rawMessage.key?.remoteJid;
  if (entryJid === 'status@broadcast' || entryJid?.endsWith('@newsletter')) return;

  // Build the rich serialized message object
  const m = await serialize(rawMessage, sock);
  if (!m) return;

  const body = m.body ?? '';
  const jid = m.from;
  const sender = m.sender;
  const botScope = getBotScope(sock);
  const isGroupMsg = m.isGroup;
  const prefixSettings = getPrefixSettings(sock);
  const commandInput = parseCommandInput(body, prefixSettings);
  const candidateCommandName = commandInput?.text.trim().split(/\s+/)[0]?.toLowerCase();
  const resolvedCandidate = candidateCommandName
    ? (client.aliases.get(candidateCommandName) || candidateCommandName)
    : '';
  const candidateCommand = resolvedCandidate ? client.commands.get(resolvedCandidate) : null;
  const isCommandMessage = Boolean(commandInput && (
    commandInput.hadPrefix || (commandInput.noPrefixMode && candidateCommand)
  ));

  // ── Country → language, once per person ─────────────────────────────
  // The first message a number sends is the only onboarding hook the bot has,
  // so this is where a +62 gets Indonesian and a +233 gets English. It writes
  // once and never again: a stored country short-circuits the parse, and a
  // language the person chose is never overwritten by their dialling code.
  // Detection must never cost a command, so every failure here is silent.
  if (sender) {
    try {
      // A LID contact carries no number; the fork's bridge knows the PN.
      const phoneJid = String(sender).endsWith('@lid') ? await resolvePhoneJid(sock, sender) : sender;
      const remembered = rememberLocale(db, sender, { phoneJid });
      if (remembered) {
        console.log(
          `[LOCALE] ${remembered.phone} → ${remembered.country} (${remembered.language}${remembered.keptChoice ? ', kept their choice' : ''})`
        );
      }
    } catch (_) { /* never block a message on locale detection */ }
  }
  // Standalone .retrieve history: record quietly in both groups and private
  // chats. This is deliberately independent from .antidelete and never sends
  // anything by itself.
  rememberRetrievableMessage(jid, {
    id: m.key.id,
    sender,
    body,
    type: m.type,
    message: rawMessage,
  });

  // Device cache: keep the last raw message metadata per sender for .device
  rememberDevice(rawMessage);

  // ── Passive XP from activity ────────────────────────────────────────────
  // Fire-and-forget: never let xp bookkeeping delay or break command handling.
  awardMessageXp(m, sock).catch(err => {
    console.error('[XP UNHANDLED] Background XP error:', err.message || err);
  });

  // Auto-read — a chat-specific override wins over the global setting. The
  // `.autoread here on|off` command writes these overrides; chats without an
  // override use the global `.autoread on|off` value (or config default).
  const autoReadSettings = db.getSessionSettings(sock);
  const chatOverrides = autoReadSettings.autoReadChats;
  const hasChatOverride = chatOverrides && Object.prototype.hasOwnProperty.call(chatOverrides, jid);
  const shouldAutoRead = hasChatOverride
    ? chatOverrides[jid] === true
    : (autoReadSettings.autoRead ?? config.autoRead);
  if (shouldAutoRead) {
    await sock.readMessages([rawMessage.key]).catch(() => {});
  }

  // AI group automations are owner-configured, allowlisted rules. Evaluation
  // is fire-and-forget so a leave/autoread action can never block moderation
  // or ordinary command handling for the current message.
  maybeBadgeReaction(sock, m).catch(() => {});
  if (isGroupMsg) {
    evaluateGroupRules({ db, sock, jid, sender, body, rawMessage, fromMe: m.fromMe }).catch((error) => {
      console.error('[AI GROUP RULE] evaluator error:', error.message || error);
    });
  }

  // ── Anti-link enforcement ───────────────────────────────────────────────
  // Runs before the prefix gate so plain link messages (no command prefix) are caught.
  if (isGroupMsg && !m.fromMe) {
    const groupData = db.getGroup(jid);
    if (groupData?.antilink) {
      if (LINK_RE.test(body)) {
        try {
          const senderIsAdmin = await m.isAdmin();
          if (!senderIsAdmin && !(await m.isOwner)) {
            try {
              await sock.sendMessage(jid, { delete: m.key });
            } catch (deleteErr) {
              console.warn('[ANTILINK] Could not delete offending message:', deleteErr.message || deleteErr);
            }
            const groupData2 = db.getGroup(jid);
            const groupWarns = groupData2.warnings || {};
            const warns = (groupWarns[sender] ?? 0) + 1;
            groupWarns[sender] = warns;
            db.setGroup(jid, { warnings: groupWarns });
            const guardChip = await mentionChip(sock, sender, jid.endsWith('@g.us') ? jid : null);
            const senderNum = guardChip.label;
            await sock.sendMessage(jid, {
              text: fill(strings.group.antilinkWarning, { user: guardChip.label, warns, maxWarns: 3 }) + (warns >= 3 ? TEXT.warningRemoved : ''),
              mentions: [sender],
            });
            if (warns >= 3) {
              try {
                await sock.groupParticipantsUpdate(jid, [sender], 'remove');
                groupWarns[sender] = 0;
                db.setGroup(jid, { warnings: groupWarns });
              } catch (_) {
                // Bot lacks admin privileges — keep warnings so spammer is caught next time
                await sock.sendMessage(jid, {
                  text: fill(TEXT.cannotRemove, { user: senderNum }),
                  mentions: [sender],
                }).catch(() => {});
              }
            }
            return;
          }
        } catch (err) {
          console.error('[ANTILINK] Error enforcing anti-link:', err.message);
        }
      }
    }
  }

  // ── Anti-tag (mass-mention) enforcement ─────────────────────────────────
  // Same enforcement shape as anti-link above: runs before the prefix gate
  // so a plain mass-mention message (no command prefix) is still caught.
  if (isGroupMsg && !m.fromMe) {
    const groupData = db.getGroup(jid);
    if (groupData?.antitag) {
      const mentioned = rawMessage.message?.extendedTextMessage?.contextInfo?.mentionedJid
        || m.msg?.contextInfo?.mentionedJid
        || [];
      if (mentioned.length >= MASS_MENTION_THRESHOLD) {
        try {
          const senderIsAdmin = await m.isAdmin();
          if (!senderIsAdmin && !(await m.isOwner)) {
            try {
              await sock.sendMessage(jid, { delete: m.key });
            } catch (deleteErr) {
              console.warn('[ANTITAG] Could not delete offending message:', deleteErr.message || deleteErr);
            }
            const groupData3 = db.getGroup(jid);
            const groupWarns = groupData3.warnings || {};
            const warns = (groupWarns[sender] ?? 0) + 1;
            groupWarns[sender] = warns;
            db.setGroup(jid, { warnings: groupWarns });
            const guardChip2 = await mentionChip(sock, sender, jid.endsWith('@g.us') ? jid : null);
            const senderNum = guardChip2.label;
            await sock.sendMessage(jid, {
              text: fill(TEXT.antitagWarning, { user: guardChip2.label, count: mentioned.length, warns, maxWarns: 3 }) + (warns >= 3 ? TEXT.warningRemoved : ''),
              mentions: [sender],
            });
            if (warns >= 3) {
              try {
                await sock.groupParticipantsUpdate(jid, [sender], 'remove');
                groupWarns[sender] = 0;
                db.setGroup(jid, { warnings: groupWarns });
              } catch (_) {
                // Bot lacks admin privileges — keep warnings
                await sock.sendMessage(jid, {
                  text: fill(TEXT.cannotRemove, { user: senderNum }),
                  mentions: [sender],
                }).catch(() => {});
              }
            }
            return;
          }
        } catch (err) {
          console.error('[ANTITAG] Error enforcing anti-tag:', err.message);
        }
      }
    }
  }

  // ── Anti-guard suite (antisticker / antispam / antiword / antidelete
  // / antiviewonce) ─────────────────────────────────────────────────────
  // Same position as antilink/antitag: before the prefix gate so plain
  // (non-command) messages are still policed. Strikes are shared with
  // antilink/antitag via the per-group warnings map.
  if (isGroupMsg && !m.fromMe) {
    try {
      const guard = db.getGroup(jid);
      const exempt = await isExempt(m);

      // Snitch cache: remember every group message (bounded per group)
      if (guard.antidelete || guard.antiviewonce) {
        snitchRemember(jid, {
          id: m.key.id, sender, body, type: m.type,
          message: rawMessage,
        });
      }

      // ── Smart anti-spam: per-sender waves / duplicates / virtex ──
      // Runs even for group admins (a spamming admin still gets kicked);
      // owner/self/linked/whitelist exempt. Clear case deletes the whole
      // wave from the start, reports, and kicks. Borderline fast human
      // only earns a strike.
      if (guard.antispam) {
        const wl = Array.isArray(guard.antibot?.whitelist) ? guard.antibot.whitelist : [];
        if (!await spamExempt(m, sender, sock, wl)) {
          const verdict = trackSpam(jid, sender, { key: m.key, body, raw: rawMessage.message });
          if (verdict.level === 'clear') {
            await enforceSpam(sock, { jid, sender, verdict, isGroup: true });
            return;
          }
          if (verdict.level === 'borderline') {
            await strikeAndKick(sock, { jid, sender, key: m.key, reason: TEXT.antiFlood });
            resetSpam(jid, sender);
            return;
          }
        }
      }

      if (!exempt) {
        // ── Anti-sticker: non-admin stickers are deleted ──
        if (guard.antisticker && m.type === 'stickerMessage') {
          await strikeAndKick(sock, { jid, sender, key: m.key, reason: TEXT.antiSticker });
          return;
        }

        // ── Anti-bot: detect and remove bot accounts ──
        if (guard.antibot?.on) {
          const whitelist = Array.isArray(guard.antibot.whitelist) ? guard.antibot.whitelist : [];
          if (!whitelist.includes(sender)) {
            const known = new Set([...client.commands.keys()]);
            for (const [alias, primary] of client.aliases) { known.add(alias); known.add(primary); }
            const nameHit   = isBotName(rawMessage.pushName);
            const streaking = trackForeignCommand(jid, sender, body, known);

            // Identity tier: bot-style NAME. Names alone are weak
            // evidence (humans get named "*_MD" too), so this routes
            // through the shared strike system instead of an instant
            // kick.
            if (nameHit) {
              await strikeAndKick(sock, {
                jid, sender, key: m.key,
                reason: fill(TEXT.antiBotName, { name: rawMessage.pushName }),
              });
              resetBotTracker(jid, sender);
              return;
            }

            // Menu wall: bots dump long decorated menu blocks. Delete
            // the block only — no strike, no warning, no kick. Admins
            // never reach here (exempt above), so admins can use bots.
            if (isMenuWall(body)) {
              await sock.sendMessage(jid, { delete: m.key }).catch(() => {});
              return;
            }

            // Foreign-command streak: 3 commands for another bot in
            // 5 minutes strikes on its own.
            if (streaking) {
              await strikeAndKick(sock, {
                jid, sender, key: m.key,
                reason: fill(TEXT.antiBotBehavior, { reasons: 'foreign command streak' }),
              });
              resetBotTracker(jid, sender);
              return;
            }
          }
        }

        // ── Anti-word: banned words are deleted ──
        // Regexes are compiled ONCE per word and cached — compiling a fresh
        // RegExp for every word on every group message was a CPU hotspot.
        if (guard.antiword?.on && Array.isArray(guard.antiword.words) && guard.antiword.words.length && body) {
          const hit = guard.antiword.words.find((w) => antiwordRe(w).test(body));
          if (hit) {
            await strikeAndKick(sock, { jid, sender, key: m.key, reason: TEXT.antiBannedWord });
            return;
          }
        }
      }
    } catch (err) {
      console.error('[ANTIGUARD] Error in anti-guard suite:', err.message);
    }
  }

  // ── Smart anti-spam (private): always on ─────────────────────────────
  // Clear spam/virtex wave in DM: delete from the start, report, block.
  // No reply to the spammer. Borderline fast typing is left alone.
  if (!isGroupMsg && !m.fromMe && sender) {
    try {
      if (!await spamExempt(m, sender, sock)) {
        const verdict = trackSpam(jid, sender, { key: m.key, body, raw: rawMessage.message });
        if (verdict.level === 'clear') {
          await enforceSpam(sock, { jid, sender, verdict, isGroup: false });
          return;
        }
      }
    } catch (err) {
      console.error('[ANTISPAM] Error in private anti-spam:', err.message);
    }
  }

  // ── Anti-view-once: save view-once media and repost it ────────────────
  // Never punishes — it rescues. Enabled per group; skips the bot's own
  // messages. Runs fire-and-forget so it never blocks the pipeline.
  if (isGroupMsg && !m.fromMe && db.getGroup(jid).antiviewonce) {
    if (isViewOnceMessage(rawMessage.message || {})) {
      handleViewOnceRescue(rawMessage, sock, jid, sender).catch((err) => {
        console.error('[ANTIVO] Error rescuing view-once:', err.message);
      });
    }
  }

  // ── AFK notifications ───────────────────────────────────────────────────
  // Runs before the prefix gate so plain (non-command) mentions/replies
  // still trigger the notice, and any message from an AFK user clears it.
  if (!m.fromMe && body) {
    try {
      const senderData = db.getUser(sender);
      const isAfkCommand = isCommandMessage && resolvedCandidate === 'afk';

      if (senderData.afk?.active && !isAfkCommand) {
        db.setUser(sender, { afk: { active: false } });
        const awayFor = formatDuration(Date.now() - senderData.afk.since);
        const afkBack = await mentionChip(sock, sender, jid.endsWith('@g.us') ? jid : null);
        await sock.sendMessage(jid, {
          text: fill(strings.group.afkBack, { user: afkBack.label, awayFor }),
          mentions: [afkBack.mentionJid],
        }, { quoted: rawMessage }).catch(() => {});
      }

      const mentionedAfk = new Set([
        ...(m.msg?.contextInfo?.mentionedJid || []),
        ...(m.quoted?.sender ? [m.quoted.sender] : []),
      ]);

      for (const jidCandidate of mentionedAfk) {
        if (jidCandidate === sender) continue;
        const targetData = db.getUser(jidCandidate);
        if (targetData.afk?.active) {
          const awayFor = formatDuration(Date.now() - targetData.afk.since);
          const afkChip = await mentionChip(sock, jidCandidate, jid.endsWith('@g.us') ? jid : null);
          await sock.sendMessage(jid, {
            text: fill(strings.group.afkNotice, { user: afkChip.label, awayFor, reason: targetData.afk.reason }),
            mentions: [afkChip.mentionJid],
          }, { quoted: rawMessage }).catch(() => {});
        }
      }
    } catch (err) {
      console.error('[AFK] Error handling AFK notification:', err.message);
    }
  }

  // ── Automatic media download ────────────────────────────────────────────
  // A message containing only a public URL behaves like `.dl <url>`. Keep
  // this before casual AI so an enabled chatbot cannot consume media links,
  // but after moderation so group link policies still win.
  if (!m.fromMe && !isCommandMessage) {
    const downloadUrl = standaloneDownloadUrl(body);
    const downloadCommand = downloadUrl && client.commands.get('download');
    if (downloadCommand) {
      const isOwner = await m.isOwner;
      const publicMode = db.getSessionSettings(sock).publicMode ?? config.publicMode;
      const userBanned = db.getUser(sender)?.banned;
      const groupBanned = isGroupMsg && db.getGroup(jid)?.isBanned;
      const cooldownKey = `${getCooldownScope(sock)}:${sender}_${downloadCommand.name}`;
      const lastUsed = client.cooldowns.get(cooldownKey);
      const cooldownMs = downloadCommand.cooldown ?? DEFAULT_COOLDOWN_MS;

      if (userBanned || (groupBanned && !isOwner)) return;
      if (!publicMode && !isOwner && !downloadCommand.requestable) return;
      if (lastUsed && Date.now() - lastUsed < cooldownMs) return;

      client.cooldowns.set(cooldownKey, Date.now());
      setTimeout(() => client.cooldowns.delete(cooldownKey), cooldownMs);
      try {
        m._activeCommand = downloadCommand.name;
        await downloadCommand.execute({
          m,
          sock,
          jid,
          sender,
          args: [downloadUrl],
          body,
          prefix: prefixSettings.displayPrefix,
          isGroup: isGroupMsg,
          isOwner,
          rawMessage,
          db,
          client,
          config,
          reply: m.reply,
          react: m.react,
        });
      } catch (err) {
        console.error('[AUTO-DL ERROR]', err.message || err);
      }
      return;
    }
  }

  // ── Sticker command shortcut ────────────────────────────────────────────
  // Runs before the prefix gate: sticker messages have no text body so they
  // would always be dropped without this check. Registered sticker commands
  // keep their guarded shortcut path; unmatched stickers may reach opt-in AI.
  if (m.type === 'stickerMessage') {
    const stickerCmd = checkStickerCommand(m);
    if (stickerCmd) {
      const resolvedName = client.aliases.get(stickerCmd) ?? stickerCmd;
      const command = client.commands.get(resolvedName);
      if (command) {
        // Sticker shortcuts must pass the SAME guards as typed commands.
        // They used to run with no checks at all, so any sticker mapped
        // to an owner-only command (or any command, for a banned user or
        // in private mode) could be triggered by anyone who sent that
        // sticker. Stickers are forwardable and their content hash is
        // stable across re-sends, so the mapping alone must never be
        // treated as permission. Keep these guards in sync with the
        // typed-command guards below; do not add a new command surface
        // without them.
        const stickerOwner = await m.isOwner;
        // Silent (private) mode — the owner keeps full use; everyone else
        // gets nothing at all, not even a denial.
        if (db.getSessionSettings(sock).silentMode && !stickerOwner) return;
        const stickerPerms = command.permissions || {};
        const stickerOwnerOnly = stickerPerms.owner ?? command.ownerOnly ?? false;
        const stickerGroupOnly = stickerPerms.groupOnly ?? command.groupOnly ?? false;
        const stickerAdminOnly = stickerPerms.admin ?? command.adminOnly ?? false;
        const stickerBotAdminRequired = stickerPerms.botAdmin ?? command.botAdmin ?? false;
        const stickerLang = getChatLanguage({ db, from: jid, isGroup: isGroupMsg, config });

        if (stickerOwnerOnly && !stickerOwner) {
          await m.reply(getRandomResponse('owner_only'));
          return;
        }
        const stickerPublicMode = db.getSessionSettings(sock).publicMode ?? config.publicMode;
        if (!stickerPublicMode && !stickerOwner && !command.requestable) {
          await m.reply.warn(getLocalizedResponse('private_mode', stickerLang));
          return;
        }
        if (stickerGroupOnly && !isGroupMsg) {
          await m.reply(getLocalizedResponse('group_only', stickerLang));
          return;
        }
        if (stickerAdminOnly && isGroupMsg) {
          const senderIsAdmin = await m.isAdmin();
          if (!senderIsAdmin && !stickerOwner) {
            await m.reply(getLocalizedResponse('permission_denied', stickerLang));
            return;
          }
        }
        if (stickerBotAdminRequired && isGroupMsg) {
          const botIsAdmin = await m.isBotAdmin();
          if (!botIsAdmin) {
            await m.reply(getRandomResponse('bot_not_admin'));
            return;
          }
        }

        // Global volume limiter, mirroring the typed-command guard below.
        // Without it, sticker spam could dodge the per-user/chat ceiling.
        if (!stickerOwner) {
          const stickerUserOk = checkRateLimit(`u:${getCooldownScope(sock)}:${sender}`, RATE_MAX_USER);
          const stickerChatOk = checkRateLimit(`c:${getCooldownScope(sock)}:${jid}`, RATE_MAX_CHAT);
          if (!stickerUserOk || !stickerChatOk) {
            try {
              await m.reply.warn(strings.common.rateLimited);
            } catch (_) {}
            return;
          }
        }

        // Per-command cooldown, mirroring the typed-command guard below.
        const stickerCooldownKey = `${getCooldownScope(sock)}:${sender}_${resolvedName}`;
        const stickerCooldownMs = command.cooldown ?? DEFAULT_COOLDOWN_MS;
        const stickerLastUsed = client.cooldowns.get(stickerCooldownKey);
        if (stickerLastUsed && Date.now() - stickerLastUsed < stickerCooldownMs) {
          const stickerRemainingSec = (stickerCooldownMs - (Date.now() - stickerLastUsed)) / 1000;
          await m.reply(getRandomResponse('cooldown', command.name, `${Math.max(0.1, stickerRemainingSec).toFixed(1)}s`));
          return;
        }

        // Banned users cannot trigger commands by sticker either.
        if (db.getUser(sender)?.banned) {
          await m.reply.error(strings.common.banned);
          return;
        }

        // Banned groups cannot trigger commands by sticker either — silent,
        // and owners are exempt so .unbanchat still works.
        if (isGroupMsg && !stickerOwner && db.getGroup(jid)?.isBanned) {
          return;
        }

        // Sticker shortcuts pay the same coin costs as typed commands —
        // otherwise a sticker mapped to a paid command would be a free
        // bypass. Same semantics: refund when the plugin throws.
        let stickerCharge = 0;
        if (!stickerOwner) {
          const cost = commandCost(command, db.getUser(sender));
          if (cost > 0) {
            const charge = chargeCoins(db, sender, cost);
            if (!charge.ok) {
              await m.reply.error(fill(strings.common.notEnoughCoins, { prefix: prefixSettings.displayPrefix }));
              return;
            }
            stickerCharge = charge.cost;
          }
        }
        // Reserve the cooldown now that the sticker command is eligible
        // to run. Denied users above return before this, so they are not
        // penalised for a denial they can fix (same as typed commands).
        client.cooldowns.set(stickerCooldownKey, Date.now());
        setTimeout(() => client.cooldowns.delete(stickerCooldownKey), stickerCooldownMs);
        try {
          m._activeCommand = command.name;
          await command.execute({
            m, sock, jid, sender,
            args: [], body: '', prefix: '',
            isGroup: isGroupMsg, isOwner: stickerOwner,
            rawMessage, db, client, config,
            reply: m.reply, react: m.react,
          });
          console.log(`[STICKER-CMD] ${command.name} ← ${sender.split('@')[0]} in ${isGroupMsg ? jid : 'DM'}`);
        } catch (err) {
          if (stickerCharge) { try { refundCoins(db, sender, stickerCharge); } catch (_) {} }
          console.error(`[STICKER-CMD ERROR] ${command.name}:`, err.message || err);
        }
      }
    }
    if (stickerCmd) return;
  }

  // Active horror investigations accept a casual exact A/B/C reply. This is
  // intentionally narrow so ordinary chat messages are never intercepted.
  if ((body.trim() || m.type === 'stickerMessage') && !isCommandMessage) {
    if (body.trim() && await handleHorrorReply(m, body, sock)) return;

    // `.ai` keeps conversation context, but never grants permission to answer
    // unrelated group traffic. Passive group replies require a mention or a
    // reply to the bot, even when a session is still active.
    const casualAiAllowed = await m.isOwner; // AI chatbot is owner-only
    // Plain-language stop: owner telling it to stop ends the session silently.
    const STOP_AI = /^(\.ai\s+)?(stop|pause|end|off|shut up|be quiet|stop responding|stop replying|go away|leave me alone)[.!]*$/i;
    if (casualAiAllowed && STOP_AI.test(body.trim())) {
      clearAiSession(botScope, jid);
      if (isGroupMsg) db.setGroup(jid, { chatbot: false }); else db.setUser(sender, { chatbot: false });
      return;
    }
    const chatbotEnabled = isGroupMsg
      ? db.getGroup(jid)?.chatbot
      : db.getUser(sender)?.chatbot;
    const activeAiSession = (!m.fromMe || sock._nexoraExtraSession) && chatbotEnabled && casualAiAllowed
      ? getActiveAiSession(botScope, jid)
      : null;
    const starterSession = activeAiSession
      ? getAiSessionForSender(botScope, jid, sender)
      : null;
    const addressedToBot = isGroupMsg && isAddressedToBot({
      rawMessage,
      message: m,
      botJid: sock.user?.id,
      botName: sock.user?.name || config.botName || 'Nexora',
      text: body,
    });
    const groupAiAllowed = !isGroupMsg || canAutoReplyInGroup({ addressedToBot });
    const aiSession = activeAiSession && groupAiAllowed ? activeAiSession : null;
    if (aiSession) {
      const aiCommand = client.commands.get('ai');
      if (aiCommand) {
        touchAiSession(botScope, jid);
        if (aiSession.conversationKey) m._aiSessionConversationKey = aiSession.conversationKey;
        if (starterSession) m._aiSessionParticipantMetadata = starterSession.participantMetadata;
        try {
          m._activeCommand = 'ai';
          await aiCommand.execute({
            m,
            sock,
            jid,
            sender,
            args: body.trim() ? [body.trim()] : [],
            body: body.trim(),
            prefix: prefixSettings.displayPrefix,
            isGroup: isGroupMsg,
            rawMessage,
            db,
            client,
            config,
            reply: m.reply,
            react: m.react,
          });
        } catch (err) {
          console.error('[AI SESSION ERROR]', err.message || err);
        }
        return;
      }
    }
    if (chatbotEnabled && (!m.fromMe || sock._nexoraExtraSession) && (body.trim() || m.type === 'stickerMessage') && casualAiAllowed && groupAiAllowed) {
      const aiCommand = client.commands.get('ai');
      if (aiCommand) {
        try {
          m._activeCommand = 'ai';
          await aiCommand.execute({
            m,
            sock,
            jid,
            sender,
            args: body.trim() ? [body.trim()] : [],
            body: body.trim(),
            prefix: prefixSettings.displayPrefix,
            isGroup: isGroupMsg,
            rawMessage,
            db,
            client,
            config,
            reply: m.reply,
            react: m.react,
          });
        } catch (err) {
          console.error('[AI AUTOREPLY ERROR]', err.message || err);
        }
        return;
      }
    }
  }

  // ── First-time user onboarding removed (was spamming groups) ──


  // In no-prefix mode, only dispatch text that resolves to a real command;
  // ordinary conversation still reaches the passive AI and chat features.
  if (!commandInput || !isCommandMessage) return;

  const prefix = commandInput.hadPrefix ? commandInput.prefix : prefixSettings.displayPrefix;
  const args = commandInput.text.trim().split(/\s+/);
  const commandName = args.shift()?.toLowerCase();
  if (!commandName) return;

  const resolvedName = client.aliases.get(commandName) || commandName;
  const command = client.commands.get(resolvedName);
  if (resolvedName === 'ai') {
    const activeAiSession = getActiveAiSession(botScope, jid);
    if (activeAiSession?.conversationKey) m._aiSessionConversationKey = activeAiSession.conversationKey;
  }

  // ── Silent (private) mode ─────────────────────────────────────────────
  // When silentMode is on, the owner keeps full use of the bot; everyone
  // else gets nothing at all — no command runs, no denial, no "did you
  // mean", no group custom command. (The owner's own .privatemode toggle
  // is the way back out.)
  if (db.getSessionSettings(sock).silentMode && !(await m.isOwner)) return;

  if (!command) {
    // ── Group custom commands (.setcmd) ─────────────────────────────────
    // Registry lookup missed — but a group admin may have DEFINED this
    // name via .setcmd. Deliberate custom commands beat the fuzzy
    // suggestion, and can never shadow built-ins (they only run here).
    // Execution is open to everyone in the group that defined them.
    if (isGroupMsg) {
      try {
        const custom = findCustomCommand(jid, commandName);
        if (custom) {
          const ccId = await resolveDisplayIdentity(sock, sender, jid.endsWith('@g.us') ? jid : null);
          const senderName = rawMessage.pushName || (ccId.number ? `+${ccId.number}` : ccId.label);
          let chatName = 'this group';
          try { chatName = (await sock.groupMetadata?.(jid))?.subject || chatName; } catch (_) {}
          await m.reply(
            custom.text
              .replaceAll('{sender}', senderName)
              .replaceAll('{chat}', chatName)
          );
          return;
        }
      } catch (_) { /* custom command failed — fall through to suggestion */ }
    }

    // ── "Did you mean?" fuzzy suggestion ──────────────────────────────
    const lang = getChatLanguage({ db, from: jid, isGroup: isGroupMsg, config });
    // Instead of silently ignoring, suggest the closest command match.
    // When a match is found, send an interactive button so the user can
    // tap to run it directly — no retyping needed.
    const allNames = [...client.commands.keys(), ...client.aliases.keys()];
    const suggestion = suggestCommand(commandName, allNames);
    if (suggestion) {
      try {
        await actionCard(sock, jid, {
          text:   `${getLocalizedResponse('not_found', lang, `${prefix}${commandName}`)}\n\n${fill(strings.common.notFoundSuggestion, { prefix, suggestion })}`,
          footer: `${config.botName}`,
        }, [
          { label: fill(TEXT.runCommand, { prefix, suggestion }), cmd: `${prefix}${suggestion}` },
          { label: TEXT.viewHelp, cmd: `${prefix}help` },
        ], { quoted: rawMessage });
      } catch (_) {
        await m.reply(
          `${getLocalizedResponse('not_found', lang, `${prefix}${commandName}`)}\n\n${fill(strings.common.notFoundSuggestion, { prefix, suggestion })}`
        );
      }
    } else {
      await m.reply(
        `${getLocalizedResponse('not_found', lang, `${prefix}${commandName}`)}\n\n${fill(strings.common.notFoundHelp, { prefix })}`
      );
    }
    return;
  }

  // ── Permission flags ────────────────────────────────────────────────────
  // Diagnostics: sender jid form + fromMe + owner result. Critical for
  // diagnosing LID-vs-PN owner mismatches on fresh links (see resolveIsOwner).
  console.log(`[CMD] ${prefix}${resolvedName} ← ${sender}${m.fromMe ? ' (fromMe)' : ''}${isGroupMsg ? ' [group]' : ' [dm]'}`);

  const perms = command.permissions || {};
  const ownerOnly = perms.owner ?? command.ownerOnly ?? false;
  const groupOnly = perms.groupOnly ?? command.groupOnly ?? false;
  const adminOnly = perms.admin ?? command.adminOnly ?? false;
  const botAdminRequired = perms.botAdmin ?? command.botAdmin ?? false;

  // Owner status is resolved once, in the serializer, following the real LID↔PN
  // bridge (sock.signalRepository.lidMapping) — do not recompute it here with a
  // raw string comparison, which breaks whenever WhatsApp presents the sender as
  // an opaque LID instead of a phone-number JID.
  // isOwner is an async getter (returns a Promise) — awaiting resolves and
  // caches it. Bare truthiness would make every check pass for everyone.
  const ownerCheck = await m.isOwner;

  // 1. Owner-only guard
  if (ownerOnly && !ownerCheck) {
    console.warn(`[CMD-DENY] ${resolvedName}: owner_only — sender ${sender} not in OWNER_NUMBERS (bot id: ${sock.user?.id})`);
    await m.reply(getRandomResponse('owner_only'));
    return;
  }

  // 2. Private mode guard — publicMode can be toggled at runtime via .self/.public
  // and is persisted in the database, so it must win over the static config default.
  const publicMode = db.getSessionSettings(sock).publicMode ?? config.publicMode;
  // requestable commands are exempt from private mode: they only FILE a
  // request (e.g. .pair) that the super owner must still approve — the
  // approval commands themselves stay owner-gated.
  if (!publicMode && !ownerCheck && !command.requestable) {
    console.warn(`[CMD-DENY] ${resolvedName}: private_mode — sender ${sender} is not owner`);
    await m.reply.warn(getLocalizedResponse('private_mode', getChatLanguage({ db, from: jid, isGroup: isGroupMsg, config })));
    return;
  }

  const permLang = getChatLanguage({ db, from: jid, isGroup: isGroupMsg, config });

  // 3. Group-only guard
  if (groupOnly && !isGroupMsg) {
    await m.reply(getLocalizedResponse('group_only', permLang));
    return;
  }

  // 4. Admin guard (sender must be a group admin)
  if (adminOnly && isGroupMsg) {
    const senderIsAdmin = await m.isAdmin();
    if (!senderIsAdmin && !ownerCheck) {
      await m.reply(getLocalizedResponse('permission_denied', permLang));
      return;
    }
  }

  // 5. Bot-admin guard (bot itself must be a group admin)
  if (botAdminRequired && isGroupMsg) {
    const botIsAdmin = await m.isBotAdmin();
    if (!botIsAdmin) {
      await m.reply(getRandomResponse('bot_not_admin'));
      return;
    }
  }

  // 6. Cooldown enforcement
  const now = Date.now();
  // Global volume limiter — caps total command throughput per user/chat
  // (per-command cooldowns alone can be dodged by cycling commands).
  if (!ownerCheck) {
    const userOk = checkRateLimit(`u:${getCooldownScope(sock)}:${sender}`, RATE_MAX_USER);
    const chatOk = checkRateLimit(`c:${getCooldownScope(sock)}:${jid}`, RATE_MAX_CHAT);
    if (!userOk || !chatOk) {
      try {
        await m.reply.warn(strings.common.rateLimited);
      } catch (_) {}
      return;
    }
  }

  const cooldownKey = `${getCooldownScope(sock)}:${sender}_${resolvedName}`;
  const cooldownMs = command.cooldown ?? DEFAULT_COOLDOWN_MS;
  const lastUsed = client.cooldowns.get(cooldownKey);

  if (lastUsed && now - lastUsed < cooldownMs) {
    const remainingMs = cooldownMs - (now - lastUsed);
    const remainingSec = remainingMs / 1000;
    let timeStr;
    if (remainingSec >= 60) {
      const mins = Math.floor(remainingSec / 60);
      const secs = Math.floor(remainingSec % 60);
      timeStr = secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
    } else {
      timeStr = `${Math.max(0.1, remainingSec).toFixed(1)}s`;
    }
    // ── Cooldown UX: suggest related commands the user can try while waiting.
    // This turns a dead-end "wait" message into an actionable pivot.
    const cooldownMsg = getRandomResponse('cooldown', command.name, timeStr);
    const sameCategory = [...client.commands.values()]
      .filter(c => c.category === command.category && c.name !== command.name)
      .slice(0, 3)
      .map(c => c.name);
    if (sameCategory.length > 0) {
      try {
        await actionCard(sock, jid, {
          text:   `${cooldownMsg}\n\n${strings.common.whileYouWait}`,
          footer: TEXT.relax,
        }, sameCategory.map(c => ({ label: `▶️ ${prefix}${c}`, cmd: `${prefix}${c}` })), { quoted: rawMessage });
      } catch (_) {
        await m.reply(cooldownMsg);
      }
    } else {
      await m.reply(cooldownMsg);
    }
    return;
  }

  // 7. Database ban check
  const userData = db.getUser(sender);
  if (userData?.banned) {
    await m.reply.error(strings.common.banned);
    return;
  }

  // 7b. Banned-group check (.banchat) — banned groups are ignored silently
  // (no reply, so the bot does not announce itself in a banned chat).
  // Owners are exempt so .unbanchat can still run in a banned chat.
  if (isGroupMsg && !ownerCheck && db.getGroup(jid)?.isBanned) {
    return;
  }

  // 8. Coin cost gate — the sink that makes coins matter. Economy earning
  // commands and core tooling stay free (see src/economy/spending.js);
  // owners never pay. Charged coins are refunded below if the plugin
  // throws, so users never pay for failures.
  let coinCharge = 0;
  if (!ownerCheck) {
    const cost = commandCost(command, userData);
    if (cost > 0) {
      const charge = chargeCoins(db, sender, cost);
      if (!charge.ok) {
        await m.reply.error(fill(strings.common.notEnoughCoins, { prefix }));
        return;
      }
      coinCharge = charge.cost;
    }
  }

  // Reserve the cooldown only after the command is eligible to run. Denied
  // users should be able to retry immediately after fixing the denial reason.
  client.cooldowns.set(cooldownKey, now);
  setTimeout(() => client.cooldowns.delete(cooldownKey), cooldownMs);

  // ── Build context for plugin execute() ─────────────────────────────────
  const ctx = {
    m,
    sock,
    jid,
    sender,
    args,
    body,
    prefix,
    commandName,
    resolvedName,
    isGroup: isGroupMsg,
    isOwner: ownerCheck,
    rawMessage,
    db,
    client,
    config,
    reply: m.reply,
    react: m.react
  };

  // ── Send "composing" presence so users see the bot is working ────────
  try {
    await sock.sendPresenceUpdate('composing', jid).catch(() => {});
  } catch (_) {}

  const _replyCountBefore = m._replyCount || 0;
  m._activeCommand = command.name;
  try {
    await command.execute(ctx);
    try { client.recordExecution(command.name, false); } catch (_) {}
    console.log(`[CMD] ${command.name} ← ${sender.split('@')[0]} in ${isGroupMsg ? jid : 'DM'}`);
    if (coinCharge) { try { await m.react('🪙'); } catch (_) {} }
    connectionMonitor.recordCommandExecuted(command.name);

    // ── Track command usage statistics ───────────────────────────────
    // stats.commandsUsed feeds the menu collector's top commands.
    try {
      if (!db.data.stats) db.data.stats = {};
      if (!db.data.stats.commandsUsed) db.data.stats.commandsUsed = {};
      db.data.stats.commandsUsed[command.name] = (db.data.stats.commandsUsed[command.name] || 0) + 1;
      db.save();
    } catch (_) {}
  } catch (execErr) {
    if (coinCharge) { try { refundCoins(db, sender, coinCharge); } catch (_) {} }
    try { client.recordExecution(command.name, true); } catch (_) {}
    console.error(`[CMD ERROR] ${command.name} threw:`, execErr.message || execErr);
    // Per-plugin error hook (client tracks these for lifecycle plugins)
    if (typeof command.onError === 'function') {
      try { await command.onError(execErr, ctx); } catch (e) {
        console.error(`[PLUGIN onError] ${command.name}:`, e.message);
      }
    }
    // Only send an error reply if the plugin didn't already send one.
    // This prevents double messages when a plugin catches an error,
    // sends its own m.reply.error(...), then re-throws.
    const _repliesAfter = m._replyCount || 0;
    if (_repliesAfter <= _replyCountBefore) {
      try {
        const errText = getRandomResponse('exec_error', command.name, execErr.message || 'Unknown error');
        const helpHint = fill(TEXT.execErrorHelp, { prefix, command: command.name });
        await m.reply(errText + helpHint);
      } catch (_) {}
    }
  } finally {
    // Stop "composing" presence regardless of success/failure
    try { await sock.sendPresenceUpdate('paused', jid).catch(() => {}); } catch (_) {}
  }

} catch (err) {
  console.error('[HANDLER ERROR] handleMessage crashed:', err.message || err);
}
}

export default handleMessage;
