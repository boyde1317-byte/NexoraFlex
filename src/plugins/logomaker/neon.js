import { sendLogo } from '../../lib/logoMaker.js';

// Edit text here
const TEXT = {
  description: 'Make a neon logo with your text. Usage: .neon <text>',
};

export default {
  name: 'neon',
  aliases: ['neonlogo'],
  category: 'logomaker',
  description: TEXT.description,
  cooldown: 15000,
  execute: async ({ m, sock, args, prefix }) => {
    await sendLogo({ m, sock, styleId: 'neon', text: args.join(' '), prefix });
  },
};
