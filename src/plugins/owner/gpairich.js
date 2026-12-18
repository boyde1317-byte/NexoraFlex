import { AIRich } from '../../lib/NIXCODE.js';

// Edit text here
const TEXT = {
  description: "Show the fixed AIRich demo card for the NEXORA MD owner.",
};

const OWNER_NUMBER = '233554213856';

export default {
  name: 'gpairich',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  cooldown: 2000,
  execute: async ({ m, sock }) => {
    try {
      await new AIRich(sock)
        .addText('👑 Owner of NEXORA MD\n\nThis is an AIRich table running on NIXCODE')
        .setFooter(`© NEXORA MD • MOONSON • 2026\n@moonson3`)
        .addSuggest([OWNER_NUMBER])
        .send(m.from, { quoted: m });
    } catch (e) {
      // If NIXCODE does not work, send normally
      await sock.sendMessage(m.from, { text: `AIRich Error: ${e.message}\n\nTry a normal relay:\n` }, { quoted: m });
      await sock.relayMessage(m.from, {
        botForwardedMessage: {
          message: {
            richResponseMessage: {
              submessages: [{ messageType: 2, messageText: 'Owner of NEXORA MD' }],
              messageType: 1,
              unifiedResponse: { data: Buffer.from(JSON.stringify({ response_id: 'gpairich-nexora' })).toString('base64') },
            },
          },
        },
      }, {});
    }
  },
};
