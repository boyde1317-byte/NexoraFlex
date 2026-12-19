import crypto from 'node:crypto';
import { nativeButtons as btn } from '../../lib/nativeButtons.js';
import { ALPHA_HEADER_JPEG } from '../../menu/alphaHeader.js';
import { prepareWAMessageMedia } from 'baileys';

// Edit text here
const TEXT = {
  description: 'Utility card: send location, webview and reminder in one hand-built card.',
  title: 'NEXORA ALPHA',
  body: '📍 Send your location\n🌐 Open the pairing portal in-app\n⏰ Set a reminder on your phone',
  footer: 'Λ NEXORA ALPHA • utility',
  ping: '🏓 Ping',
  menu: '📋 Menu',
  portal: '🌐 Pairing Portal',
  reminder: '⏰ Reminder',
};

export default {
  name: 'utility',
  aliases: ['util'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { owner: true },
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    const { imageMessage } = await prepareWAMessageMedia(
      { image: ALPHA_HEADER_JPEG },
      { upload: sock.waUploadToServer },
    );
    return await sock.relayMessage(
      m.from,
      {
        messageContextInfo: { messageSecret: crypto.randomBytes(32) },
        interactiveMessage: {
          header: {
            title: TEXT.title,
            hasMediaAttachment: true,
            imageMessage: { ...imageMessage, jpegThumbnail: ALPHA_HEADER_JPEG },
          },
          body: { text: TEXT.body },
          footer: { text: TEXT.footer },
          nativeFlowMessage: {
            buttons: [
              btn.quickReply(TEXT.ping, `${p}ping`),
              btn.quickReply(TEXT.menu, `${p}menu`),
              btn.openWebview(TEXT.portal, 'https://nexoraflex-production.up.railway.app/pair'),
              btn.ctaReminder(TEXT.reminder, 'utility-test'),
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
