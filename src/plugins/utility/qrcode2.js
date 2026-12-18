
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Generate a QR code image from text or a URL (quickchart). Usage: .qrcode2 <text>',
  usage: 'Usage: `{prefix}qrcode2 <text>`\n\nExample: `{prefix}qrcode2 https://github.com`',
  tooBig: 'Text too long. Max {max} characters for QR codes.',
  error: 'QR code service unavailable.',
  caption: '✅ *QR Code Generated*\n\n📄 Content: {text}',
  failed: 'Could not generate the QR code: {error}',
};
/**
 * qrcode2.js — .qrcode2 — QR code image from text or a URL.
 *
 * Ported from LUNA MD plugins/tools-qrcode.js. The LUNA original used the
 * quickchart.io QR endpoint via conn.sendFile; NexoraFlex has no sendFile,
 * so the image is fetched to a buffer first and sent with sock.sendMessage.
 *
 * Why qrcode2: NexoraFlex already ships src/plugins/utility/qr.js (.qr,
 * aliases qrcode/makeqr/genqr) via api.qrserver.com. This one keeps the
 * LUNA quickchart implementation as a second option — no alias claimed,
 * so the house command is untouched.
 */
export default {
  name: 'qrcode2',
  aliases: [],
  category: 'utility',
  description: TEXT.description,
  cooldown: 4000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const text = args.join(' ').trim();
    if (!text) {
      return await m.reply(fill(TEXT.usage, { prefix: p }));
    }
    if (text.length > 900) {
      return await m.reply.error(fill(TEXT.tooBig, { max: 900 }));
    }
    try {
      const res = await fetch(`https://quickchart.io/qr?text=${encodeURIComponent(text)}`, {
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(TEXT.error);
      const buffer = Buffer.from(await res.arrayBuffer());
      await sock.sendMessage(m.from, {
        image: buffer,
        caption: fill(TEXT.caption, { text: text.length > 80 ? `${text.slice(0, 77)}...` : text }),
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  },
};
