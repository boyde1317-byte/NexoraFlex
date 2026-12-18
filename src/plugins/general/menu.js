import { showMenu } from '../../menu/index.js';

// Edit text here
const TEXT = {
  description: 'Shows the interactive command menu in your active presentation style.',
};

export default {
  name: 'menu',
  aliases: ['?'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ sock, m, args }) => {
    const customStyle = args[0] ? args[0].toLowerCase() : null;
    await showMenu(sock, m, customStyle);
  }
};
