// Edit text here
const TEXT = {
  description: 'Leave the current group (owner only).',
  farewell: '👋 Λ NEXORA ALPHA is leaving. Bye!',
  groupOnly: 'This command only works in a group.',
};

export default {
  name: 'bye',
  aliases: ['leave', 'leavegroup'],
  category: 'group',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,

  execute: async ({ sock, m }) => {
    if (!m.isGroup) return m.reply(TEXT.groupOnly);
    await m.reply(TEXT.farewell);
    await sock.groupLeave(m.from);
  },
};
