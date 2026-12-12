/**
 * testcallquote.js — render test for a fake call-log quoted context.
 *
 * Usage: .testcallquote
 * Sends text with the callLogMesssage shape below as the quoted context.
 * The triple-s field name is the actual WhatsApp proto spelling.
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
      callOutcome: "1",
      durationSecs: "0",
      callType: "REGULAR",
      participants: [{
        jid: "0@s.whatsapp.net",
        callOutcome: "1"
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
    return sock.sendMessage(
      m.from,
      { text: '🧪 Fake call quote test\n\nVideo call log quoted above.' },
      {
        quoted: {
          ...fakeCallQuote,
          key: {
            ...fakeCallQuote.key,
            id: 'BAE5' + Math.random().toString(36).slice(2, 10).toUpperCase(),
          },
        },
      },
    );
  },
};
