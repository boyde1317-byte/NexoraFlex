import { withReactionStatus } from '../../lib/cosmetics.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Upscale and enhance an image.',
  ihancerReturnedHttp: 'The enhancer returned an error ({status}).',
  enhancerReturnedAnEmpty: 'The enhancer returned an empty image.',
  upscalesAndSharpensAn: 'Upscales and sharpens an image.\n\nReply to an image with `{prefix}hd`, or send an image with the caption `{prefix}hd`.',
  hdImageTitle: 'HD IMAGE',
  couldNotDownloadThe: 'Could not download the image — it may have expired.',
  enhancedUpscaledAndDenoised: '*ENHANCED* — upscaled and denoised.',
};

/**
 * Enhance an image buffer through ihancer.com's public API.
 * method: 1 = quality enhance, higher methods exist server-side but 1 is
 * the stable keyless path OURIN ships with.
 */
export async function enhanceImage(imageBuffer, method = 1) {
  const blob = new Blob([imageBuffer], { type: 'image/jpeg' });
  const form = new FormData();
  form.set('method', String(method));
  form.set('is_pro_version', 'true');
  form.set('is_enhancing_more', 'false');
  form.set('max_image_size', 'high');
  form.set('file', blob, 'file.jpg');

  const res = await fetch('https://ihancer.com/api/enhance', {
    method: 'POST',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36',
      Referer: 'https://ihancer.com/app/',
    },
    body: form,
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(fill(TEXT.ihancerReturnedHttp, { status: res.status }));
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length < 1024) throw new Error(TEXT.enhancerReturnedAnEmpty);
  return buffer;
}

export default {
  name: 'hd',
  aliases: ['remini', 'enhance', 'upscale'],
  category: 'media',
  description: TEXT.description,
  cooldown: 10_000,

  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    const hasImage = m.type === 'imageMessage';
    const quotedImage = m.quoted && m.quoted.type === 'imageMessage';

    if (!hasImage && !quotedImage) {
      return await m.reply.info(
        fill(TEXT.upscalesAndSharpensAn, { prefix: p }),
        TEXT.hdImageTitle
      );
    }

    await withReactionStatus(m, async () => {
      try {
        const buffer = hasImage ? await m.download() : await m.quoted.download();
        if (!buffer || buffer.length === 0) {
          return await m.reply.error(TEXT.couldNotDownloadThe);
        }
        const enhanced = await enhanceImage(buffer);
        await sock.sendMessage(m.from, {
          image: enhanced,
          caption: TEXT.enhancedUpscaledAndDenoised,
        }, { quoted: m });
      } catch (err) {
        console.error('[hd]', err.message);
        return await m.reply.error(fill(strings.common.failedAction, { action: 'Enhancement', error: err.message }));
      }
    });
  },
};
