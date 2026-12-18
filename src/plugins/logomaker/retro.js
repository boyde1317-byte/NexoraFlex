import { sendLogo } from '../../lib/logoMaker.js';

// Edit text here
const TEXT = {
  description: 'Make a retro logo with your text. Usage: .retro <text>',
};

export default {
  name: 'retro',
  aliases: ['vintage', 'retrologo'],
  category: 'logomaker',
  description: TEXT.description,
  cooldown: 15000,
  execute: async ({ m, sock, args, prefix }) => {
    await sendLogo({ m, sock, styleId: 'retro', text: args.join(' '), prefix });
  },
};
