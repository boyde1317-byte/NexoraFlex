import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Generates a QR code image from any text or URL.',
  usage: 'Usage: `{prefix}qr <text or URL>`\n\nExamples:\n• `{prefix}qr https://github.com`\n• `{prefix}qr Hello World`\n• `{prefix}qr +233597514499`',
  message: 'QR CODE GENERATOR',
  tooBig: 'Text too long. Max {max} characters for QR codes.',
  error: 'QR code service unavailable.',
  caption: '✅ *QR Code Generated*\n\n📄 Content: {text}',
  text: '✅ QR code ready. Scan away. ✦',
  footer: '{botName} • QR Studio',
  label: '🔄 Another QR',
  label2: '🔗 Shorten URL',
};

export default {
  name: 'qr',
  aliases: ['qrcode', 'makeqr', 'genqr'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 4000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const text = args.join(' ').trim();
    if (!text) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.message
      );
    }

    if (text.length > 900) {
      return await m.reply.error(fill(TEXT.tooBig, { max: 900 }));
    }

    await withReactionStatus(m, async () => {
      const url = `https://api.qrserver.com/v1/create-qr-code/?size=512x512&margin=20&color=000000&bgcolor=ffffff&data=${encodeURIComponent(text)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(TEXT.error);

      const buffer = Buffer.from(await res.arrayBuffer());
      await sock.sendMessage(m.from, {
        image: buffer,
        caption: fill(TEXT.caption, { text: text.length > 80 ? text.slice(0, 77) + '...' : text }),
      }, { quoted: m });

      try {
        await mixedCard(sock, m.from, {
          text: TEXT.text,
          footer: fill(TEXT.footer, { botName: brand.name }),
        }, [
          { kind: 'action', label: TEXT.label,  cmd: `${p}qr` },
          { kind: 'action', label: TEXT.label2,  cmd: `${p}tinyurl` },
        ], { quoted: m });
      } catch (_) {}
    });
  }
};
