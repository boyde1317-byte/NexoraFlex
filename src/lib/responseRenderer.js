import { ALPHA_FULLTEXT_HEADER_JPEG } from '../menu/alphaFulltextHeader.js';

export const DEFAULT_RESPONSE_MODE = 'documentMessage';

export const RESPONSE_MODES = Object.freeze({
  documentMessage: {
    key: 'documentMessage',
    title: '📄 DocumentMessage',
    description: 'Official NEXORA document reply with image preview',
  },
  contact: {
    key: 'contact',
    title: '👤 Contact reply',
    description: 'Text reply with the NEXORA contact context',
  },
  quotedCards: {
    key: 'quotedCards',
    title: '🃏 All quoted reply cards',
    description: 'Use the existing quoted card on every reply',
  },
  orderCard: {
    key: 'orderCard',
    title: '🛍️ Order card reply',
    description: 'Render replies as a WhatsApp catalog-style card',
  },
});

const MODE_ALIASES = new Map([
  ['document', 'documentMessage'],
  ['documentmessage', 'documentMessage'],
  ['default', 'documentMessage'],
  ['contact', 'contact'],
  ['quoted', 'quotedCards'],
  ['quotedcards', 'quotedCards'],
  ['cards', 'quotedCards'],
  ['order', 'orderCard'],
  ['ordercard', 'orderCard'],
  ['order-card', 'orderCard'],
  ['catalog', 'orderCard'],
  ['catalogcard', 'orderCard'],
]);

export function normalizeResponseMode(value) {
  const raw = String(value || '').trim();
  if (RESPONSE_MODES[raw]) return raw;
  return MODE_ALIASES.get(raw.toLowerCase()) || DEFAULT_RESPONSE_MODE;
}

export function getResponseMode(db, sock) {
  return normalizeResponseMode((sock && db?.getSessionSettings ? db.getSessionSettings(sock) : db?.getSettings?.())?.responseMode);
}

export function buildDocumentResponseContext(jid) {
  return {
    participant: '0@s.whatsapp.net',
    quotedMessage: {
      contactMessage: {
        displayName: 'NEXORA MD',
        vcard: 'BEGIN:VCARD\nVERSION:3.0\nN:;NEXORA MD;;;\nFN:NEXORA MD\nEND:VCARD',
      },
    },
    remoteJid: jid,
    mentionedJid: ['0@s.whatsapp.net'],
    forwardingScore: 1,
    isForwarded: true,
    forwardedNewsletterMessageInfo: {
      newsletterJid: '120363406397452589@newsletter',
      newsletterName: 'NEXORA MD Updates',
    },
  };
}

let responseImagePromise;
async function getResponseImage() {
  responseImagePromise ||= Promise.resolve(ALPHA_FULLTEXT_HEADER_JPEG);
  return responseImagePromise;
}

function safeRecipientName(value) {
  const name = [...String(value || 'there')]
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code >= 32 && code !== 127 && !/[<>:"/\\|?*]/.test(char);
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  return name || 'there';
}

function greetingFileName(recipientName, date = new Date()) {
  const hour = date.getUTCHours();
  const greeting = hour < 12 ? 'good morning' : hour < 17 ? 'good afternoon' : 'good evening';
  return `Hey ${safeRecipientName(recipientName)}, ${greeting}.jpg`;
}

export async function sendDocumentResponse(sock, jid, text, {
  contextInfo,
  quoted,
  recipientName,
  ...options
} = {}) {
  const imageBuffer = await getResponseImage();
  const officialContext = buildDocumentResponseContext(jid);
  return sock.sendMessage(jid, {
    document: imageBuffer,
    mimetype: 'image/jpeg',
    fileName: greetingFileName(recipientName),
    caption: text,
    jpegThumbnail: imageBuffer,
    contextInfo: { ...officialContext, ...(contextInfo || {}) },
    ...options,
    // Cosmetic byte metadata: 999 KiB, so clients display a value near 999 KB.
    fileLength: 999 * 1024,
  }, quoted ? { quoted } : {});
}

export async function sendOrderCardResponse(sock, jid, text, {
  contextInfo,
  quoted,
  ...options
} = {}) {
  const imageBuffer = await getResponseImage();
  const officialContext = buildDocumentResponseContext(jid);
  const sellerJid = (sock.user?.id || '0@s.whatsapp.net').replace(/:\d+(?=@)/, '');
  return sock.sendMessage(jid, buildOrderCardPayload({
    orderText: text,
    thumbnail: imageBuffer,
    orderTitle: 'NEXORA MD',
    sellerJid,
    contextInfo: { ...officialContext, ...(contextInfo || {}) },
    ...options,
  }), quoted ? { quoted } : {});
}

export function buildOrderCardPayload({ orderText, ...options } = {}) {
  return {
    orderText,
    itemCount: 2027,
    totalAmount1000: 999_990,
    totalCurrencyCode: 'BTC',
    ...options,
  };
}
