// Menu 4 (yonoReceipt): review_and_pay payment sheet with the whole
// command listing in footer.text. Payment fields stay verbatim; a refused
// sheet falls back to plain text.
import crypto from 'crypto';
import { generateWAMessageFromContent } from 'baileys';
import brand from '../../../config/brand.js';
import owner from '../../../config/owner.js';
import { CROWN_JPEG_THUMBNAIL } from '../crownThumbnail.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Receipt-style category listing — payment sheet card with every command in the footer',
  address: 'Bot Wa Multi Device',
  categoriesTitle: '〽️{botName} Categories',
  totalCommands: '{botName} - Total: {count} Commands',
};

// Styled brand name only when running under the brand name.
const displayName = (name) => (name === brand.name && brand.display?.name ? brand.display.name : name);

const RECEIPT_NODES = [{
  tag: 'biz',
  attrs: {},
  content: [{
    tag: 'interactive',
    attrs: { type: 'native_flow', v: '1' },
    content: [{ tag: 'native_flow', attrs: { name: 'order_details' } }],
  }],
}];

export function buildReceiptListing(categories = {}, prefix = '.') {
  let footer = '';
  let total = 0;

  for (const cat of Object.keys(categories)) {
    footer += `┌─────┤⁺₊⊹ ${String(cat).toUpperCase()} ⊹₊⁺├─────┘\n`;
    for (const cmd of categories[cat] || []) {
      footer += `❖> '${prefix}${cmd.name}\n`;
      total += 1;
    }
    footer += '\n';
  }

  if (!footer) {
    footer = `❖> '${prefix}menu\n❖> '${prefix}ping\n❖> '${prefix}owner`;
    total = 3;
  }

  return { footer: footer.trim(), total };
}

// Kept pure so it can be checked without a socket.
export function buildReceiptCard({ categories = {}, botName = '', ownerNumber = '', ownerUsername = '', prefix = '.' } = {}) {
  const name = displayName(botName || brand.name);
  const { footer, total } = buildReceiptListing(categories, prefix);
  const number = String(ownerNumber || '').replace(/[^0-9]/g, '');

  return {
    messageContextInfo: {
      // The client needs a 32-byte secret to render the card at all.
      messageSecret: crypto.randomBytes(32),
    },
    interactiveMessage: {
      header: {
        hasMediaAttachment: true,
        locationMessage: {
          degreesLatitude: 0,
          degreesLongitude: 0,
          name: name,
          address: TEXT.address,
          jpegThumbnail: CROWN_JPEG_THUMBNAIL,
        },
      },
      body: { text: fill(TEXT.categoriesTitle, { botName: name }) },
      footer: { text: footer },
      nativeFlowMessage: {
        buttons: [{
          name: 'review_and_pay',
          buttonParamsJson: JSON.stringify({
            currency: 'USD',
            payment_type: 'upr',
            total_amount: { value: 0, offset: 100 },
            reference_id: name,
            type: 'physical-goods',
            order: { status: 'pending', order_type: 'PAYMENT_REQUEST' },
            payment_settings: [{
              type: 'payment_account',
              payment_account: {
                account_type: 'digital_wallet',
                identifier_type: 'phone_number',
                identifier_value: number ? `+${number}` : '',
                institution_name: fill(TEXT.totalCommands, { botName: name, count: total }),
                beneficiary_name: ownerUsername ? `https://wa.me/@${ownerUsername}` : '',
              },
            }],
          }),
        }],
        messageVersion: 1,
      },
      contextInfo: {
        stanzaId: `BAE5${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
        participant: '0@s.whatsapp.net',
        remoteJid: 'status@broadcast',
        expiration: 7776000,
        disappearingMode: { initiator: 0 },
      },
    },
  };
}

export const yonoMenu = {
  id: 4,
  name: 'yonoReceipt',
  description: TEXT.description,
  supportedMessages: ['interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const body = buildReceiptCard({
      categories: menuData.categories || {},
      botName: menuData.botName,
      ownerNumber: menuData.ownerNumber,
      ownerUsername: owner.ownerUsername,
      prefix: menuData.prefix || '.',
    });

    try {
      const generated = generateWAMessageFromContent(m.from, body, {
        ...(sock.user?.id ? { userJid: sock.user.id } : {}),
      });
      await sock.relayMessage(m.from, generated.message, {
        messageId: generated.key.id,
        additionalNodes: RECEIPT_NODES,
      });
      return true;
    } catch (err) {
      console.warn('[MENU yonoReceipt] receipt card failed, falling back to text:', err.message);
      await sock.sendMessage(m.from, { text: buildReceiptListing(menuData.categories || {}, menuData.prefix || '.').footer }, { quoted: m });
      return true;
    }
  },
};

export default yonoMenu;
