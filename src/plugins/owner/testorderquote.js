// Edit text here
const TEXT = {
  description: "Render-test fake order quote thumbnail probes A/B/C. Usage: .testorderquote",
  title: "NEXORA MD",
  probe: (label, detail, bytes) =>
    `🧪 Order quote probe ${label} — ${detail} (thumbnail ${bytes} bytes). Image on the side?`,
  bodyNoImage: "🧪 Order quote test — brand image not found, sent without thumbnail.",
};

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildFakeOrderQuote } from '../../lib/waUtils.js';
import { ALPHA_FULLTEXT_HEADER_JPEG } from '../../menu/alphaFulltextHeader.js';

const LOGO_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../media/brand/nexora-logo.jpg',
);

function loadThumbnail() {
  try {
    const buf = fs.readFileSync(LOGO_PATH);
    if (buf.length > 0) return buf;
  } catch (_) {}
  return ALPHA_FULLTEXT_HEADER_JPEG?.length ? ALPHA_FULLTEXT_HEADER_JPEG : null;
}

// Real WhatsApp order thumbnails are tiny; the full-size logo (144KB)
// painted no image in the quote strip, so probes resize it down.
async function resizeThumbnail(buf, size) {
  try {
    const { default: sharp } = await import('sharp');
    return await sharp(buf)
      .resize(size, size, { fit: 'cover' })
      .jpeg({ quality: 70 })
      .toBuffer();
  } catch (_) {
    return buf; // fallback: original buffer, label still shows byte size
  }
}

async function sendProbe(sock, jid, label, detail, thumbnail, extraOrderFields = {}) {
  const quote = buildFakeOrderQuote({
    title: TEXT.title,
    orderTitle: TEXT.title,
    itemCount: 1,
    ...(thumbnail ? { thumbnail } : {}),
  });
  Object.assign(quote.message.orderMessage, extraOrderFields);
  // Hand-relay like .quotelab: sendMessage({ quoted }) can drop/alter
  // quote shapes in getContentType processing; relaying the
  // extendedTextMessage keeps orderMessage + thumbnail intact.
  return sock.relayMessage(jid, {
    extendedTextMessage: {
      text: thumbnail
        ? TEXT.probe(label, detail, thumbnail.length)
        : TEXT.bodyNoImage,
      contextInfo: {
        stanzaId: quote.key.id,
        participant: quote.key.participant,
        remoteJid: quote.key.remoteJid,
        quotedMessage: quote.message,
      },
    },
  }, {});
}

export default {
  name: 'testorderquote',
  aliases: ['orderquotetest'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, sock }) => {
    const original = loadThumbnail();
    if (!original) return sendProbe(sock, m.from, 'A', 'no image', null);

    const thumb100 = await resizeThumbnail(original, 100);
    const thumb300 = await resizeThumbnail(original, 300);

    await sendProbe(sock, m.from, 'A', '100x100 jpeg q70', thumb100);
    await sendProbe(sock, m.from, 'B', '300x300 jpeg q70', thumb300);
    await sendProbe(sock, m.from, 'C', '100x100 + amount GHS', thumb100, {
      totalAmount1000: 1000,
      totalCurrencyCode: 'GHS',
    });
  },
};
