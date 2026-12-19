import crypto from 'node:crypto';
import { nativeButtons as btn } from '../../lib/nativeButtons.js';

// Edit text here
const TEXT = {
  description: 'Owner-only hand-built test card for the send_location button.',
  title: '📍 SEND LOCATION TEST',
  subtitle: 'Hand-built like .test2',
  body: 'Tap Send Location below — WhatsApp should open the location picker.\nCompanion buttons included: exotic buttons do not paint alone.',
  footer: 'Λ NEXORA ALPHA • sendloc',
  ping: '🏓 Ping',
  menu: '📋 Menu',
};

export default {
  name: 'sendloc',
  aliases: ['testsendloc', 'sendlocation'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { owner: true },
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    return await sock.relayMessage(
      m.from,
      {
        messageContextInfo: { messageSecret: crypto.randomBytes(32) },
        interactiveMessage: {
          header: { title: TEXT.title, subtitle: TEXT.subtitle },
          body: { text: TEXT.body },
          footer: { text: TEXT.footer },
          nativeFlowMessage: {
            buttons: [
              btn.quickReply(TEXT.ping, `${p}ping`),
              btn.quickReply(TEXT.menu, `${p}menu`),
              btn.ctaUrl('🌐 Repo', 'https://github.com/boyde1317-byte/NexoraFlex'),
              btn.ctaCopy('📋 Copy Repo', 'https://github.com/boyde1317-byte/NexoraFlex'),
              btn.ctaReminder('⏰ Reminder', 'sendloc-test'),
              btn.sendLocation(),
              btn.addressMessage(),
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
