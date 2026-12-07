/**
 * fulltext.js — .fulltext / .fulltextlist
 *
 * Sends the complete command list in the supplied location-header interactive
 * envelope, using the shared crown thumbnail artwork.
 */
import crypto from 'node:crypto';
import { buildTextMenu } from '../../menu/formatter.js';
import { collectMenuData } from '../../menu/collector.js';
import { CROWN_JPEG_THUMBNAIL } from '../../menu/crownThumbnail.js';

export default {
  name: 'fulltext',
  aliases: ['fulltextlist', 'textlist'],
  category: 'general',
  description: 'Shows the complete command list with the crown header.',
  cooldown: 2000,

  execute: async ({ sock, m }) => {
    const menuData = collectMenuData(sock);
    const text = buildTextMenu(menuData);
    const jid = m.from || m.key?.remoteJid || m.chat;

    await sock.relayMessage(jid, {
      viewOnceMessage: {
        message: {
          messageContextInfo: {},
          interactiveMessage: {
            header: {
              hasMediaAttachment: true,
              locationMessage: {
                degreesLatitude: 0,
                degreesLongitude: 0,
                name: 'NEXORA MD',
                address: 'Bot Wa Multi Device',
                jpegThumbnail: CROWN_JPEG_THUMBNAIL,
              },
            },
            body: { text },
            nativeFlowMessage: {},
            contextInfo: {
              stanzaId: m.key?.id || crypto.randomBytes(12).toString('hex').toUpperCase(),
              participant: m.sender,
              quotedMessage: { conversation: '.fulltext' },
              mentionedJid: m.sender ? [m.sender] : [],
              forwardingScore: 9,
              isForwarded: true,
            },
          },
        },
      },
    }, {
      additionalNodes: [{
        tag: 'biz',
        attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: '1718667227' },
        content: [
          { tag: 'engagement', attrs: { customer_service_state: 'open', conversation_state: 'open' } },
          {
            tag: 'interactive',
            attrs: { type: 'native_flow', v: '1' },
            content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
          },
        ],
      }],
    });
  },
};
