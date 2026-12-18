import { withReactionStatus } from '../../lib/cosmetics.js';
import { checkWhatsApp } from '../../lib/waBanCheck.js';
import { richTableCard, selectMenu } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Check if a phone number is on WhatsApp and whether it has been banned.",
  whatsappBanCheckProvide: `🔎 *WHATSAPP BAN CHECK*

Provide a number to check, or reply to a message and run this command.`,
  ownerOnlyCommand: "Owner-only command",
  lookupOptions: "⚙️ Lookup Options",
  relatedCommands: "Related Commands",
  getChatId: "🆔 Get Chat ID",
  getJidCurrentChat: "Get JID for current chat",
  userInfo: "👤 User Info",
  lookUpUserDetails: "Look up user details",
  couldNotParseAs: "Could not parse that as a valid phone number. Include the country code, e.g. `6281234567890`.",
  checkFailedErr: "*Check failed:* {err}",
  whatsapp: "On WhatsApp",
  unknownLookupFailed: "Unknown (lookup failed)",
  yes: "✅ Yes",
  no: "❌ No",
  resolvedJid: "Resolved JID",
  banned: "🚫 BANNED",
  banStatus: "Ban Status",
  appealToken: "Appeal Token",
  appAppeal: "In-App Appeal",
  notAvailable: "Not available",
  restrictedOfficialWaRequired: "⚠️ Restricted (official WA required)",
  deepCheckThrottledTry: "⏳ Deep check throttled — try again in ~{mins} min",
  unknownProbeThrottled: "Unknown (probe throttled)",
  cleanNotBanned: "✅ Clean — not banned",
  banStatusUnverifiableStatus: "ℹ️ Ban status unverifiable ({status})",
  whatsappBanCheck: "🔎 WHATSAPP BAN CHECK",
  nexoraWaCheck: "NEXORA • WA Check",
  checkCompleteNumberStatus: `Check complete for *{number}*

Status: *{statusLabel}*`,
  whatWouldLikeDo: "What would you like to do next?",
  moreActions: "⚙️ More Actions",
  lookupActions: "Lookup Actions",
  checkAnotherNumber: "🔁 Check Another Number",
  runNewBanCheck: "Run a new ban check",
  getCurrentChatJid: "Get current chat JID",
  nexoraWaCheck2: "_NEXORA • WA Check_",
  headerField: "Field",
  headerValue: "Value",
};

export default {
  name: 'checkwa',
  aliases: ['checkban', 'wacheck', 'iswabanned'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    let raw = args[0];

    // If no explicit arg, try quoted sender
    if (!raw && m.quoted?.sender) raw = m.quoted.sender;

    if (!raw) {
      return await selectMenu(sock, m.from, {
        text:   TEXT.whatsappBanCheckProvide,
        footer: TEXT.ownerOnlyCommand,
      }, TEXT.lookupOptions, [
        { title: TEXT.relatedCommands, rows: [
          { id: `${p}checkchid`,  title: TEXT.getChatId,  description: TEXT.getJidCurrentChat },
          { id: `${p}userinfo`,    title: TEXT.userInfo,     description: TEXT.lookUpUserDetails },
        ]},
      ], [], { quoted: m });
    }

    const cleaned = raw.replace(/@s\.whatsapp\.net|@g\.us/g, '').replace(/[^\d+]/g, '');
    const jid     = cleaned.startsWith('+') ? cleaned : `+${cleaned}`;

    if (jid.length < 6) {
      return await m.reply.error(TEXT.couldNotParseAs);
    }

    await withReactionStatus(m, async () => {
      // Layer 1 — instant existence check via the connected socket
      let exists = null;
      let resolvedJid = null;
      try {
        const [o] = await sock.onWhatsApp(jid.replace('+', ''));
        exists      = Boolean(o?.exists);
        resolvedJid = o?.jid || null;
      } catch (err) {
        console.warn('[checkwa] onWhatsApp lookup failed:', err.message);
      }

      // Layer 2 — deep ban probe (throttled by WA to ≈1 check/hour)
      let result;
      try {
        result = await checkWhatsApp(jid);
      } catch (err) {
        console.error('[checkwa]', err);
        await m.reply.error(fill(TEXT.checkFailedErr, { err: err.message || err }));
        throw err;
      }

      const rows = [['Number', result.number]];
      rows.push([TEXT.whatsapp, exists === null ? TEXT.unknownLookupFailed : exists ? TEXT.yes : TEXT.no]);
      if (resolvedJid) rows.push([TEXT.resolvedJid, resolvedJid]);
      let statusLabel;

      if (result.isBanned) {
        statusLabel = TEXT.banned;
        rows.push([TEXT.banStatus, statusLabel]);
        if (result.data?.violation_type)           rows.push(['Violation',   result.data.violation_type]);
        if (result.data?.appeal_token)             rows.push([TEXT.appealToken, result.data.appeal_token]);
        if (result.data?.in_app_ban_appeal != null) {
          rows.push([TEXT.appAppeal, result.data.in_app_ban_appeal ? 'Available' : TEXT.notAvailable]);
        }
      } else if (result.isNeedOfficialWa) {
        statusLabel = TEXT.restrictedOfficialWaRequired;
        rows.push([TEXT.banStatus, statusLabel]);
      } else if (result.status === 'unavailable') {
        const mins = Math.ceil((result.retryAfter || 3600) / 60);
        statusLabel = fill(TEXT.deepCheckThrottledTry, { mins: mins });
        rows.push([TEXT.banStatus, TEXT.unknownProbeThrottled]);
      } else if (result.status === 'clean') {
        statusLabel = TEXT.cleanNotBanned;
        rows.push([TEXT.banStatus, statusLabel]);
      } else {
        statusLabel = fill(TEXT.banStatusUnverifiableStatus, { status: result.reason || result.status });
        rows.push([TEXT.banStatus, statusLabel]);
      }

      try {
        await richTableCard(sock, m.from, {
          title:   TEXT.whatsappBanCheck,
          headers: [TEXT.headerField, TEXT.headerValue],
          rows,
          footer:  TEXT.nexoraWaCheck,
        }, { quoted: m });

        return await selectMenu(sock, m.from, {
          text:   fill(TEXT.checkCompleteNumberStatus, { number: result.number, statusLabel: statusLabel }),
          footer: TEXT.whatWouldLikeDo,
        }, TEXT.moreActions, [
          { title: TEXT.lookupActions, rows: [
            { id: `${p}checkwa `,     title: TEXT.checkAnotherNumber, description: TEXT.runNewBanCheck },
            { id: `${p}checkchid`,   title: TEXT.getChatId,          description: TEXT.getCurrentChatJid },
            { id: `${p}userinfo`,    title: TEXT.userInfo,              description: TEXT.lookUpUserDetails },
          ]},
        ], [], { quoted: m });
      } catch (err) {
        console.warn('[checkwa] Tier 1 failed:', err.message);
        const { replyTable } = await import('../../lib/cosmetics.js');
        await replyTable(m, sock, {
          caption: TEXT.whatsappBanCheck,
          rows,
          footer:  TEXT.nexoraWaCheck2,
        });
      }
    });
  }
};
