import assert from 'node:assert/strict';
import { canAutoReplyInGroup, isAddressedToBot } from '../src/lib/aiReplyGate.js';

const botJid = '15551234567:4@s.whatsapp.net';

assert.equal(isAddressedToBot({ botJid, message: {} }), false, 'ordinary message is not addressed to the bot');
assert.equal(isAddressedToBot({ botJid, botName: 'Nexora', text: 'Nexora, can you help?' }), true, 'a direct name address is answered');
assert.equal(isAddressedToBot({ botJid, botName: 'Nexora', text: 'Hey Nexora can you help?' }), true, 'a greeting followed by the bot name is answered');
assert.equal(isAddressedToBot({ botJid, botName: 'Nexora', text: 'I like Nexora, it is funny.' }), false, 'incidental name mentions do not trigger replies');
assert.equal(isAddressedToBot({ botJid, botName: 'Nexora', text: 'Nexoraflex is a project.' }), false, 'a longer word starting with the bot name does not trigger replies');
assert.equal(isAddressedToBot({ botJid: '', message: { mentionedJid: [botJid] } }), false, 'missing bot identity fails closed');
assert.equal(isAddressedToBot({
  botJid,
  rawMessage: {
    message: {
      extendedTextMessage: {
        text: '@Nexora help',
        contextInfo: { mentionedJid: ['15551234567@s.whatsapp.net'] },
      },
    },
  },
}), true, 'a mention matches the bot account despite device suffix differences');
assert.equal(isAddressedToBot({
  botJid,
  rawMessage: {
    message: {
      ephemeralMessage: {
        message: {
          extendedTextMessage: {
            contextInfo: { mentionedJid: ['15551234567@s.whatsapp.net'] },
          },
        },
      },
    },
  },
}), true, 'mentions are found in wrapped message payloads');
assert.equal(isAddressedToBot({
  botJid,
  message: { quoted: { key: { fromMe: true } } },
}), true, 'replying to a bot-authored message addresses the bot');
assert.equal(isAddressedToBot({
  botJid,
  message: { quoted: { sender: '15551234567@s.whatsapp.net' } },
}), true, 'a quoted sender matching the bot addresses it');
assert.equal(isAddressedToBot({
  botJid,
  message: { quoted: { sender: '15550000000@s.whatsapp.net' } },
}), false, 'replying to another member is not a bot reply');
assert.equal(canAutoReplyInGroup({ starterSession: null, addressedToBot: false }), false, 'unrelated member chatter is ignored');
assert.equal(canAutoReplyInGroup({ starterSession: true, addressedToBot: false }), false, 'an active session never permits ambient group replies');
assert.equal(canAutoReplyInGroup({ starterSession: null, addressedToBot: true }), true, 'explicit mentions or replies are answered');

console.log('AI reply gate regression tests passed.');
