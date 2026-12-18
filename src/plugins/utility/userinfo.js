import { db } from '../../database/db.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { getLevelProgress, rankBadge, streakEmoji, progressBar } from '../../economy/leveling.js';
import { getDisplayName } from '../../lib/displayName.js';
import { toSmallcaps } from '../../lib/smallcaps.js';

import { formatDuration } from '../../lib/utils.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { resolvePhoneJid } from '../../core/serializer.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Shows your detailed user profile with stats and account info.',
  message: 'Hidden (WhatsApp LID)',
  message2: 'Unknown',
  message3: '▸ *{value}*  : {value2} XP away',
  message4: '▸ *{value}*    : {streak} day{value2} {value3}',
  title: 'User Info',
  message5: 'Tap to chat with +{phone}',
  userProfile: 'User Profile',
  name: 'Name',
  number: 'Number',
  status: 'Status',
  banned: '🚫 Banned',
  premium: '⭐ Premium',
  active: '✅ Active',
  leveling: 'Leveling',
  level: 'Level',
  totalXp: 'Total XP',
  progress: 'Progress',
  nextLvl: 'Next lvl',
  coins: 'Coins',
  streak: 'Streak',
  account: 'Account',
  memberSince: 'Member since',
  accountAge: 'Account age',
  warnings: 'Warnings',
  banReason: 'Ban reason',
  notSpecified: 'Not specified',
  lastDaily: 'Last daily',
};

/** Strip device/agent suffix: '123:5@s.whatsapp.net' → '123@s.whatsapp.net' */
const bareJid = (jid) => (jid || '').split(':')[0];

/**
 * Resolve the human-readable phone number behind a JID.
 * Returns the bare digits (no '+'), or null when it can't be resolved.
 *
 * @param {import('baileys').WASocket} sock
 * @param {string}  jid       Target JID (phone or LID form)
 * @param {boolean} fromMe    Whether the lookup target is the bot itself
 * @param {string}  groupJid  Chat JID, used for the group metadata bridge
 * @returns {Promise<string|null>}
 */
async function resolveDisplayPhone(sock, jid, fromMe = false, groupJid = null) {
  const norm = bareJid(jid);
  if (!norm) return null;

  // Already a phone-number JID — digits are the answer.
  if (norm.endsWith('@s.whatsapp.net')) return norm.split('@')[0];

  if (norm.endsWith('@lid')) {
    // 1. Authoritative LID → phone mapping from the signal repository
    //    (populated once a session exists for the LID).
    try {
      const pn = await resolvePhoneJid(sock, norm);
      if (pn && pn !== norm && pn.endsWith('@s.whatsapp.net')) {
        return pn.split('@')[0];
      }
    } catch (_) { /* no mapping stored yet */ }

    // 2. Group metadata bridge — WhatsApp stamps phone_number/lid attrs on
    //    each participant node, no session required. Works for any member
    //    of a group the bot is in, even brand-new LIDs.
    if (groupJid && groupJid.endsWith('@g.us')) {
      try {
        const meta = await sock.groupMetadata(groupJid);
        const p = meta?.participants?.find(part =>
          bareJid(part.id) === norm || bareJid(part.lid) === norm
        );
        if (p?.phoneNumber) return p.phoneNumber.replace(/[^0-9]/g, '');
      } catch (_) { /* not in group / rate-limited */ }
    }

    // 3. Self lookup — the bot's own number is always known.
    if (fromMe && sock.user?.id) return bareJid(sock.user.id).split('@')[0];
  }

  return null;
}

/**
 * Fetch a JID's profile picture as a Buffer (for the adReply thumbnail).
 * Returns null on any failure — the default logo is used instead.
 *
 * @param {import('baileys').WASocket} sock
 * @param {string} jid
 * @returns {Promise<Buffer|null>}
 */
async function fetchProfilePicture(sock, jid) {
  try {
    const url = await sock.profilePictureUrl(bareJid(jid), 'image');
    if (!url) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    // Reject empty / oversized (WA rejects huge thumbnails)
    return (buf.length > 0 && buf.length < 500_000) ? buf : null;
  } catch (_) {
    return null;
  }
}

export default {
  name: 'userinfo',
  aliases: ['whoami', 'profile2'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 2000,
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';

    // Allow viewing other users: .userinfo @mention or .userinfo <number>
    let targetJid = m.sender;
    if (m.mentioned && m.mentioned.length > 0) {
      targetJid = m.mentioned[0];
    } else if (args[0] && /^\d+$/.test(args[0].replace(/[^0-9]/g, ''))) {
      targetJid = args[0].replace(/[^0-9]/g, '') + '@s.whatsapp.net';
    }

    const user = db.getUser(targetJid);

    const phone = await resolveDisplayPhone(
      sock,
      targetJid,
      m.fromMe || targetJid === bareJid(sock.user?.id),
      m.isGroup ? m.from : null
    );
    const numberLabel = phone ? `+${phone}` : TEXT.message;

    // Name lookup goes through the resolved phone JID — getDisplayName calls
    // onWhatsApp() with the digits, which only works for phone numbers, never
    // opaque LIDs.
    const name = await getDisplayName(sock, phone ? `${phone}@s.whatsapp.net` : targetJid);

    const progress = getLevelProgress(user.xp || 0);
    const streak = user.streak || 0;
    const memberSince = user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric',
    }) : TEXT.message2;

    // Account age
    const accountAge = user.createdAt
      ? formatDuration(Date.now() - user.createdAt)
      : TEXT.message2;

    const lines = [
      `👤 *${toSmallcaps(TEXT.userProfile)}*`,
      ``,
      `▸ *${toSmallcaps(TEXT.name)}*      : ${name}`,
      `▸ *${toSmallcaps(TEXT.number)}*    : ${numberLabel}`,
      `▸ *${toSmallcaps(TEXT.status)}*    : ${user.banned ? TEXT.banned : user.premium ? TEXT.premium : TEXT.active}`,
      ``,
      `${'─'.repeat(22)}`,
      `📊 *${toSmallcaps(TEXT.leveling)}*`,
      ``,
      `▸ *${toSmallcaps(TEXT.level)}*     : ${progress.level} ${rankBadge(progress.level)}`,
      `▸ *${toSmallcaps(TEXT.totalXp)}*  : ${progress.xp.toLocaleString()}`,
      `▸ *${toSmallcaps(TEXT.progress)}*  : ${progressBar(progress.xpIntoLevel, progress.nextLevelXp - progress.currentLevelXp)}`,
      fill(TEXT.message3, { value: toSmallcaps(TEXT.nextLvl), value2: progress.xpToNextLevel.toLocaleString() }),
      `▸ *${toSmallcaps(TEXT.coins)}*     : ${(user.coins || 0).toLocaleString()} 🪙`,
      fill(TEXT.message4, { value: toSmallcaps(TEXT.streak), streak, value2: streak !== 1 ? 's' : '', value3: streakEmoji(streak) }),
      ``,
      `${'─'.repeat(22)}`,
      `📋 *${toSmallcaps(TEXT.account)}*`,
      ``,
      `▸ *${toSmallcaps(TEXT.memberSince)}* : ${memberSince}`,
      `▸ *${toSmallcaps(TEXT.accountAge)}*  : ${accountAge}`,
      `▸ *${toSmallcaps(TEXT.warnings)}*    : ${user.warnings || 0}/3`,
    ];

    if (user.banned) {
      lines.push(`▸ *${toSmallcaps(TEXT.banReason)}* : ${user.banReason || TEXT.notSpecified}`);
    }

    if (user.lastDaily) {
      const lastDaily = new Date(user.lastDaily);
      lines.push(`▸ *${toSmallcaps(TEXT.lastDaily)}* : ${lastDaily.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`);
    }

    const text = asciiBuilder.box(TEXT.title, lines);

    // AdReply banner carries the target's own profile picture + name, and
    // tapping it opens a wa.me chat with their number.
    const pfp = await fetchProfilePicture(sock, phone ? `${phone}@s.whatsapp.net` : targetJid);
    const contextInfo = await buildEnrichedContextInfo({
      adTitle: name,
      adBody: phone ? fill(TEXT.message5, { phone }) : TEXT.userProfile,
      sourceUrl: phone ? `https://wa.me/${phone}` : undefined,
      thumbnail: pfp || undefined,
      renderLargerThumbnail: true,
    });

    await m.reply(text, { contextInfo });
  },
};
