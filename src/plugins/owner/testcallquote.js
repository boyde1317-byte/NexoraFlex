/**
 * testcallquote.js — render test for a fake call-log quoted context.
 *
 * Usage: .testcallquote
 * Relays text with the callLogMesssage shape below inside
 * contextInfo.quotedMessage. The triple-s field name is the actual WhatsApp
 * proto spelling.
 *
 * This must relay by hand: sock.sendMessage({ quoted }) runs the quote
 * through Baileys' getContentType(), which does not know callLogMesssage and
 * silently replaces the quoted message with {} — the strip never paints.
 * Enum fields are numeric because proto fromObject drops string "1".
 */

const fakeCallQuote = {
  key: {
    remoteJid: "status@broadcast",
    participant: "0@s.whatsapp.net",
    fromMe: false
  },
  message: {
    callLogMesssage: {
      isVideo: true,
      callOutcome: 1,
      durationSecs: 0,
      callType: "REGULAR",
      participants: [{
        jid: "0@s.whatsapp.net",
        callOutcome: 1
      }]
    }
  }
};

export default {
  name: 'testcallquote',
  aliases: ['callquote'],
  category: 'owner',
  description: 'Render-test the fake call-log quote. Usage: .testcallquote',
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, sock }) => {
    return sock.relayMessage(m.from, {
      extendedTextMessage: {
        text: '🧪 Fake call quote test\n\nVideo call log quoted above.',
        contextInfo: {
          stanzaId: 'BAE5' + Math.random().toString(36).slice(2, 10).toUpperCase(),
          participant: fakeCallQuote.key.participant,
          remoteJid: fakeCallQuote.key.remoteJid,
          quotedMessage: fakeCallQuote.message,
        },
      },
    }, {});
  },
};
