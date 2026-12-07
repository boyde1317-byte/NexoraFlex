import { readFile } from 'node:fs/promises';

const RESPONSE_THUMBNAIL = new URL('../../media/tests/nexora-compatibility.png', import.meta.url);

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
});

const MODE_ALIASES = new Map([
  ['document', 'documentMessage'],
  ['documentmessage', 'documentMessage'],
  ['default', 'documentMessage'],
  ['contact', 'contact'],
  ['quoted', 'quotedCards'],
  ['quotedcards', 'quotedCards'],
  ['cards', 'quotedCards'],
]);

export function normalizeResponseMode(value) {
  const raw = String(value || '').trim();
  if (RESPONSE_MODES[raw]) return raw;
  return MODE_ALIASES.get(raw.toLowerCase()) || DEFAULT_RESPONSE_MODE;
}

export function getResponseMode(db) {
  return normalizeResponseMode(db?.getSettings?.()?.responseMode);
}

export function buildDocumentResponseContext(jid) {
  return {
    participant: '0@s.whatsapp.net',
    quotedMessage: {
      contactMessage: {
        displayName: 'NEXORA Test Contact',
        vcard: 'BEGIN:VCARD\nVERSION:3.0\nN:;NEXORA Test;;;\nFN:NEXORA Test Contact\nEND:VCARD',
      },
    },
    remoteJid: jid,
    mentionedJid: ['0@s.whatsapp.net'],
    forwardingScore: 1,
    isForwarded: true,
    forwardedNewsletterMessageInfo: {
      newsletterJid: '120363406397452589@newsletter',
      newsletterName: 'NEXORA Compatibility Test Channel',
    },
  };
}

let thumbnailPromise;
async function getResponseThumbnail() {
  thumbnailPromise ||= readFile(RESPONSE_THUMBNAIL);
  return thumbnailPromise;
}

export async function sendDocumentResponse(sock, jid, text, { contextInfo, quoted, ...options } = {}) {
  const thumbnail = await getResponseThumbnail();
  const officialContext = buildDocumentResponseContext(jid);
  return sock.sendMessage(jid, {
    document: thumbnail,
    mimetype: 'image/png',
    fileName: 'NEXORA response',
    caption: text,
    jpegThumbnail: thumbnail,
    contextInfo: { ...officialContext, ...(contextInfo || {}) },
    ...options,
  }, quoted ? { quoted } : {});
}
