import crypto from 'node:crypto';
import { nativeButtons as btn } from '../../lib/nativeButtons.js';
import { ALPHA_HEADER_JPEG } from '../../menu/alphaHeader.js';
import { prepareWAMessageMedia } from 'baileys';

// Edit text here
const TEXT = {
  description: 'Quick tools: send location, open the pairing portal, set a reminder.',
  title: 'NEXORA ALPHA',
  body: 'Tap a button below:\n\n🏓 *Ping* — check the bot is alive\n📋 *Menu* — open the main menu\n🌐 *Pairing Portal* — link a number in-app\n⏰ *Remind me* — set a reminder on your phone\n📍 *Send Location* — share where you are\n🏠 *Provide address* — send your address',
  footer: 'Λ NEXORA ALPHA • utility',
  ping: '🏓 Ping',
  menu: '📋 Menu',
  portal: '🌐 Pairing Portal',
  reminder: '⏰ Reminder',
};

export default {
  name: 'utility',
  aliases: ['util'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 5000,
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
              btn.ctaReminder(TEXT.reminder, 'utility'),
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
