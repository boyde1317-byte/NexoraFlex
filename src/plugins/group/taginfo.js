import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { getLevelProgress, progressBar, rankBadge } from '../../economy/leveling.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Show info about a user. Reply to their message or @mention them.',
  usage: 'Usage:\n• Reply to someone\'s message and type `{prefix}taginfo`\n• Or `{prefix}taginfo @user`',
  message: 'USER INFO',
  message2: 'Number',
  message3: 'Name',
  message4: 'On WhatsApp',
  message5: '✅ Yes',
  message6: 'Group Admin',
  message7: '❌ No',
  message8: 'Level',
  message9: 'XP',
  message10: 'Coins',
  message11: 'Progress',
  message12: 'Streak',
  message13: '{streak} days',
  title: '👤 USER INFO — +{number}',
  message14: 'Field',
  message15: 'Value',
  footer: '{botName} • Tag Info',
  title2: 'USER INFO — +{number}',
  noReason: 'No reason',
};

export default {
  name: 'taginfo',
  aliases: ['userinfo2', 'checkuser'],
  category: 'group',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, db, prefix }) => {
    const p = prefix || '.';

    // Determine target
    let targetJid = null;
    if (m.quoted?.sender) {
      targetJid = m.quoted.sender;
    } else if (m.msg?.contextInfo?.mentionedJid?.length) {
      targetJid = m.msg.contextInfo.mentionedJid[0];
    }

    if (!targetJid) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.message
      );
    }

    await withReactionStatus(m, async () => {
      const targetId = await resolveDisplayIdentity(sock, targetJid, m.from);
      const number = targetId.number || targetId.label;
      const userData = db.getUser(targetJid);
      const progress = getLevelProgress(userData.xp ?? 0);
      const badge = rankBadge(progress.level);
      const bar = progressBar(progress.xpIntoLevel, progress.nextLevelXp - progress.currentLevelXp);

      // Try to get their name from WhatsApp
      let userName = null;
      try {
        const [contact] = await sock.onWhatsApp(targetJid).catch(() => []);
        if (contact) {
          userName = sock.store?.contacts?.get(targetJid)?.name || sock.store?.contacts?.get(targetJid)?.notify || null;
        }
      } catch (_) {}

      // Check admin status in group
      let isAdmin = false;
      let isBotAdmin = false;
      const isGroup = m.from?.endsWith('@g.us');
      if (isGroup) {
        try {
          const metadata = await sock.groupMetadata(m.from);
          const participant = metadata.participants.find(p => p.id === targetJid);
          if (participant) {
            isAdmin = participant.admin === 'admin' || participant.admin === 'superadmin';
          }
        } catch (_) {}
      }

      // Check AFK status
      const afkActive = userData.afk?.active;
      const afkReason = userData.afk?.reason;

      const rows = [
        [TEXT.message2,   `+${number}`],
        ...(userName ? [[TEXT.message3, userName]] : []),
        [TEXT.message4, TEXT.message5],
        ...(isGroup ? [[TEXT.message6, isAdmin ? TEXT.message5 : TEXT.message7]] : []),
        [TEXT.message8,    `${progress.level} (${badge})`],
        [TEXT.message9,       (userData.xp ?? 0).toLocaleString()],
        [TEXT.message10,    `🪙 ${(userData.coins ?? 0).toLocaleString()}`],
        [TEXT.message11, bar],
        ...(userData.streak ? [[TEXT.message12, fill(TEXT.message13, { streak: userData.streak })]] : []),
        ...(afkActive ? [['AFK', `💤 ${afkReason || TEXT.noReason}`]] : []),
      ];

      try {
        await richTableCard(sock, m.from, {
          title:   fill(TEXT.title, { number }),
          headers: [TEXT.message14, TEXT.message15],
          rows,
          footer: fill(TEXT.footer, { botName: brand.name }),
        }, { quoted: m });
      } catch (err) {
        console.warn('[taginfo] richTableCard failed:', err.message);
        const lines = rows.map(([k, v]) => `${k.padEnd(12)} : ${v}`);
        await m.reply(asciiBuilder.box(fill(TEXT.title2, { number }), lines));
      }
    });
  }
};
