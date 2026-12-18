import crypto from 'node:crypto';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Open WhatsApp\'s native reminder timer picker.',
  message: 'Choose when WhatsApp should remind you about:\n\n*{value}*',
  message2: 'Choose a timer below to set a reminder on your device.',
  title: '⏰ Set a Reminder',
  title2: 'WhatsApp native timer',
  text: '{botName} • Native Reminder',
  message3: '⏰ Select timer',
  message4: '❌ Cancel reminder',
};

export default {
  name: 'reminder',
  aliases: ['setreminder'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 3000,

  execute: async ({ m, sock, args }) => {
    const label = args.join(' ').trim();
    const body = label
      ? fill(TEXT.message, { value: label.slice(0, 180) })
      : TEXT.message2;

    await sock.relayMessage(
      m.from,
      {
        messageContextInfo: {
          messageSecret: crypto.randomBytes(32),
        },
        interactiveMessage: {
          header: { title: TEXT.title, subtitle: TEXT.title2 },
          body: { text: body },
          footer: { text: fill(TEXT.text, { botName: brand.name }) },
          nativeFlowMessage: {
            buttons: [
              {
                name: 'cta_reminder',
                buttonParamsJson: JSON.stringify({ display_text: TEXT.message3 }),
              },
              {
                name: 'cta_cancel_reminder',
                buttonParamsJson: JSON.stringify({ display_text: TEXT.message4 }),
              },
            ],
            messageVersion: 1,
          },
          contextInfo: { expiration: 7776000, disappearingMode: { initiator: 0 } },
        },
      },
      {
        additionalAttributes: { expiration: '7776000' },
        additionalNodes: [{
          tag: 'biz',
          attrs: {},
          content: [{
            tag: 'interactive',
            attrs: { type: 'native_flow', v: '1' },
            content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
          }],
        }],
      },
    );
  },
};
