import { sendLogo } from '../../lib/logoMaker.js';

// Edit text here
const TEXT = {
  description: 'Make a fire logo with your text. Usage: .fire <text>',
};

export default {
  name: 'fire',
  aliases: ['firelogo'],
  category: 'logomaker',
  description: TEXT.description,
  cooldown: 15000,
  execute: async ({ m, sock, args, prefix }) => {
    await sendLogo({ m, sock, styleId: 'fire', text: args.join(' '), prefix });
  },
};
