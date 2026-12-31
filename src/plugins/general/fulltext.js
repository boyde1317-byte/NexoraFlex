import crypto from 'node:crypto';
import { buildTextMenuParts } from '../../menu/formatter.js';
import { collectMenuData } from '../../menu/collector.js';
import { ALPHA_FULLTEXT_HEADER_JPEG } from '../../menu/alphaFulltextHeader.js';
import { resolveDisplayIdentity } from '../../lib/identity.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Shows the complete command list with the crown header.',
  headerAddress: 'Λ',
};

export default {
  name: 'fulltext',
  aliases: ['fulltextlist', 'textlist'],
  category: 'general',
  description: TEXT.description,
  cooldown: 2000,

  execute: async ({ sock, m }) => {
    const menuData = collectMenuData(sock, m);
    const identity = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null).catch(() => null);
    const rawName = identity?.username || identity?.pushName || menuData.pushName;
    menuData.pushName = rawName && !/^\d+$/.test(rawName) ? rawName : 'friend';
    if (await Promise.resolve(m.isOwner).catch(() => false)) menuData.role = '👑 Owner';
    menuData.botName = 'NEXORA';
    const sessionPhone = (sock.user?.id || '').split(':')[0].split('@')[0];
    menuData.ownerName = sessionPhone ? `@${sessionPhone}` : 'owner';
    const { body, footer } = buildTextMenuParts(menuData);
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
                name: 'NEXORA',
                address: TEXT.headerAddress,
                jpegThumbnail: ALPHA_FULLTEXT_HEADER_JPEG,
              },
            },
            body: { text: body },
            footer: { text: footer },
            nativeFlowMessage: {},
            contextInfo: {
              stanzaId: m.key?.id || crypto.randomBytes(12).toString('hex').toUpperCase(),
              participant: m.sender,
              quotedMessage: { conversation: '.fulltext' },
              mentionedJid: [...new Set([m.sender, sessionPhone ? `${sessionPhone}@s.whatsapp.net` : null].filter(Boolean))],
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
