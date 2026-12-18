import { sendLogo } from '../../lib/logoMaker.js';

// Edit text here
const TEXT = {
  description: 'Make a mascot logo with your text. Usage: .mascot <text>',
};

export default {
  name: 'mascot',
  aliases: ['wolf', 'wolflogo'],
  category: 'logomaker',
  description: TEXT.description,
  cooldown: 15000,
  execute: async ({ m, sock, args, prefix }) => {
    await sendLogo({ m, sock, styleId: 'mascot', text: args.join(' '), prefix });
  },
};
