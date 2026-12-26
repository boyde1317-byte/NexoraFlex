// Edit text here
const TEXT = {
  description: "Render-test fake order quote with image attached. Usage: .testorderquote",
  title: "NEXORA MD",
  body: "🧪 Order quote test — image attached as the small thumbnail on the side of the quote.",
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

export default {
  name: 'testorderquote',
  aliases: ['orderquotetest'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, sock }) => {
    const thumbnail = loadThumbnail();
    const quote = buildFakeOrderQuote({
      title: TEXT.title,
      orderTitle: TEXT.title,
      itemCount: 1,
      ...(thumbnail ? { thumbnail } : {}),
    });
    // Hand-relay like .quotelab: sendMessage({ quoted }) can drop/alter
    // quote shapes in getContentType processing; relaying the
    // extendedTextMessage keeps orderMessage + thumbnail intact.
    return sock.relayMessage(m.from, {
      extendedTextMessage: {
        text: thumbnail ? TEXT.body : TEXT.bodyNoImage,
        contextInfo: {
          stanzaId: quote.key.id,
          participant: quote.key.participant,
          remoteJid: quote.key.remoteJid,
          quotedMessage: quote.message,
        },
      },
    }, {});
  },
};
