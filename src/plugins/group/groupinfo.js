import { withReactionStatus, replyTable } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Shows detailed metadata for the current group.',
  failed: 'Could not retrieve group metadata.',
  message: 'Unknown',
  message2: '🔒 Admins only',
  message3: '🌐 All members',
  message4: '{days} day{days2}',
  message5: '{days} month{days2}',
  message6: '{days} year{days2}',
  message7: 'Group Name',
  message8: 'Group ID',
  message9: 'Created',
  message10: '{createdAt} ({groupAge} old)',
  message11: 'Description',
  message12: 'Members',
  message13: '{total} ({regularMembers} regular, {adminCount} admin{value})',
  message14: 'Admins',
  message15: 'Send Messages',
  message16: 'Edit Info',
  message17: 'Ephemeral',
  offLabel: 'Off',
  caption: '📋 GROUP INFO',
  footer: '🔗 Invite: https://chat.whatsapp.com/{inviteCode}',
};

export default {
  name: 'groupinfo',
  aliases: ['ginfo', 'gcinfo', 'groupdetails'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true },
  cooldown: 5000,
  execute: async ({ m, sock }) => {
    await withReactionStatus(m, async () => {
      const meta = await sock.groupMetadata(m.from);
      if (!meta) throw new Error(TEXT.failed);

      const admins = meta.participants.filter(p => p.admin).map(p => `+${p.phoneNumber ? String(p.phoneNumber).replace(/[^0-9]/g, '') : (String(p.id).endsWith('@lid') ? 'member' : String(p.id).split('@')[0])}`);
      const total     = meta.participants.length;
      const adminCount = admins.length;
      const createdAt = meta.creation
        ? new Date(meta.creation * 1000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : TEXT.message;

      const restrict = meta.restrict ? TEXT.message2 : TEXT.message3;
      const announce = meta.announce ? TEXT.message2 : TEXT.message3;

      const regularMembers = total - adminCount;
      const groupAge = meta.creation
        ? (() => {
            const days = Math.floor((Date.now() - meta.creation * 1000) / 86400000);
            if (days < 30) return fill(TEXT.message4, { days, days2: days !== 1 ? 's' : '' });
            if (days < 365) return fill(TEXT.message5, { days: Math.floor(days / 30), days2: Math.floor(days / 30) !== 1 ? 's' : '' });
            return fill(TEXT.message6, { days: Math.floor(days / 365), days2: Math.floor(days / 365) !== 1 ? 's' : '' });
          })()
        : TEXT.message;

      const rows = [
        [TEXT.message7,   meta.subject],
        [TEXT.message8,     m.from],
        [TEXT.message9,      fill(TEXT.message10, { createdAt, groupAge })],
        [TEXT.message11,  (meta.desc || 'None').slice(0, 60)],
        [TEXT.message12,      fill(TEXT.message13, { total, regularMembers, adminCount, value: adminCount !== 1 ? 's' : '' })],
        [TEXT.message14,       `${adminCount} (${admins.slice(0, 3).join(', ')}${adminCount > 3 ? '...' : ''})`],
        [TEXT.message15, announce],
        [TEXT.message16,    restrict],
        [TEXT.message17,    meta.ephemeralDuration ? `${meta.ephemeralDuration / 86400}d` : TEXT.offLabel],
      ];

      await replyTable(m, sock, {
        caption: TEXT.caption,
        rows,
        footer: meta.inviteCode ? fill(TEXT.footer, { inviteCode: meta.inviteCode }) : undefined,
      });
    });
  }
};
