import { withReactionStatus } from '../../lib/cosmetics.js';

// Edit text here
const TEXT = {
  description: 'Mentions all group members silently — no @names shown in the message.',
  failed: 'Could not retrieve group members.',
};

export default {
  name: 'hidetag',
  aliases: ['htag', 'stag', 'silentall'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  cooldown: 8000,
  execute: async ({ m, sock, args }) => {
    await withReactionStatus(m, async () => {
      const meta = await sock.groupMetadata(m.from);
      if (!meta) throw new Error(TEXT.failed);

      const mentions = meta.participants.map(p => p.id);
      const text = args.join(' ').trim() || '📢';

      await sock.sendMessage(m.from, { text, mentions }, { quoted: m });
    });
  }
};
