/**
 * reminder.js — native WhatsApp reminder picker.
 *
 * .reminder opens WhatsApp's own timer selector through the cta_reminder
 * native-flow button. This is intentionally separate from .remind, which
 * creates a bot-delivered, restart-safe reminder in Nexora's database.
 */
import crypto from 'node:crypto';

export default {
  name: 'reminder',
  aliases: ['setreminder'],
  category: 'utility',
  description: "Open WhatsApp's native reminder timer picker.",
  cooldown: 3000,

  execute: async ({ m, sock, args }) => {
    const label = args.join(' ').trim();
    const body = label
      ? `Choose when WhatsApp should remind you about:\n\n*${label.slice(0, 180)}*`
      : 'Choose a timer below to set a reminder on your device.';

    await sock.relayMessage(
      m.from,
      {
        messageContextInfo: {
          messageSecret: crypto.randomBytes(32),
        },
        interactiveMessage: {
          header: { title: '⏰ Set a Reminder', subtitle: 'WhatsApp native timer' },
          body: { text: body },
          footer: { text: 'NEXORA MD • Native Reminder' },
          nativeFlowMessage: {
            buttons: [
              {
                name: 'cta_reminder',
                buttonParamsJson: JSON.stringify({ display_text: '⏰ Select timer' }),
              },
              {
                name: 'cta_cancel_reminder',
                buttonParamsJson: JSON.stringify({ display_text: '❌ Cancel reminder' }),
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
