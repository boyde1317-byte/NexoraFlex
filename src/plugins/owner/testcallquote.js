// Edit text here
const TEXT = {
  description: "Render-test the fake call-log quote. Usage: .testcallquote",
};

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
  description: TEXT.description,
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
