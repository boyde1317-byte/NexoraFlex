import { sendLogo } from '../../lib/logoMaker.js';

// Edit text here
const TEXT = {
  description: 'Make a metallic logo with your text. Usage: .metallic <text>',
};

export default {
  name: 'metallic',
  aliases: ['3d', 'threed', 'chrome'],
  category: 'logomaker',
  description: TEXT.description,
  cooldown: 15000,
  execute: async ({ m, sock, args, prefix }) => {
    await sendLogo({ m, sock, styleId: 'metallic', text: args.join(' '), prefix });
  },
};
