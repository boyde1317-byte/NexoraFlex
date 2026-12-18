import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Send the developer\'s contact card.',
  developerName: 'Moonson',
  developerTitle: 'Developer',
};

const DEV_NUMBER = '233554213856';

export default {
  name: 'creator2',
  aliases: [],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock }) => {
    const vcard =
      'BEGIN:VCARD\n' +
      'VERSION:3.0\n' +
      `N:;${TEXT.developerName};;;\n` +
      `FN:${TEXT.developerName}\n` +
      `ORG:${brand.name}\n` +
      `TITLE:${TEXT.developerTitle}\n` +
      `TEL;type=CELL;type=VOICE;waid=${DEV_NUMBER}:${DEV_NUMBER}\n` +
      'END:VCARD';
    await sock.sendMessage(
      m.from,
      { contacts: { displayName: TEXT.developerName, contacts: [{ vcard }] } },
      { quoted: m }
    );
  },
};
