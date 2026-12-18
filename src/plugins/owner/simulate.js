// Edit text here
const TEXT = {
  description: "Preview a group event (welcome/bye/promote/demote) without changing membership. Usage: .simulate welcome @user",
};

const ACTIONS = {
  add: 'add',
  invite: 'add',
  welcome: 'add',
  bye: 'remove',
  kick: 'remove',
  leave: 'remove',
  remove: 'remove',
  promote: 'promote',
  demote: 'demote',
};

export default {
  name: 'simulate',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true, groupOnly: true },
  cooldown: 2000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const event = (args[0] || '').toLowerCase();
    if (!event || !ACTIONS[event]) {
      return await m.reply.info(
        `Example:\n${p}simulate welcome @user\n${p}simulate bye @user\n${p}simulate promote @user\n${p}simulate demote @user`,
        'SIMULATE'
      );
    }
    const part = m.mentioned?.[0] || m.quoted?.sender || m.sender;
    const action = ACTIONS[event];
    await m.reply(`*Simulating ${event}...*`);
    try {
      sock.ev?.emit('group-participants.update', {
        id: m.from,
        participants: [part],
        action,
      });
    } catch (err) {
      return await m.reply.error(`Simulation failed: ${err.message}`);
    }
  },
};
