import { sendLogo } from '../../lib/logoMaker.js';

// Edit text here
const TEXT = {
  description: 'Make a gaming logo with your text. Usage: .gaming <text>',
};

export default {
  name: 'gaming',
  aliases: ['esports', 'esportslogo'],
  category: 'logomaker',
  description: TEXT.description,
  cooldown: 15000,
  execute: async ({ m, sock, args, prefix }) => {
    await sendLogo({ m, sock, styleId: 'gaming', text: args.join(' '), prefix });
  },
};
