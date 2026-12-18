import { sendLogo } from '../../lib/logoMaker.js';

// Edit text here
const TEXT = {
  description: 'Make a glass logo with your text. Usage: .glass <text>',
};

export default {
  name: 'glass',
  aliases: ['glasslogo'],
  category: 'logomaker',
  description: TEXT.description,
  cooldown: 15000,
  execute: async ({ m, sock, args, prefix }) => {
    await sendLogo({ m, sock, styleId: 'glass', text: args.join(' '), prefix });
  },
};
