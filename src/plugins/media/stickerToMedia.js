import { getStickerTarget, stickerToMedia } from '../../lib/stickerMedia.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Convert a sticker to PNG, or an animated sticker to MP4 automatically.',
  replyToA: 'Reply to a sticker with {prefix}toimg. Static stickers become PNG images; animated stickers become MP4 video.',
  convertedAnimatedStickerTo: '🎞️ Converted animated sticker to video',
  convertedStickerToImage: '🖼️ Converted sticker to image',
  couldNotConvertThat: 'Could not convert that sticker: {error}',
};

export default {
  name: 'toimg',
  aliases: ['toimage', 'stickerimage'],
  category: 'media',
  description: TEXT.description,
  cooldown: 4000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    const target = getStickerTarget(m);
    if (!target) {
      return await m.reply(fill(TEXT.replyToA, { prefix: p }));
    }

    try {
      const result = await stickerToMedia(await target.download());
      if (result.type === 'video') {
        return await sock.sendMessage(m.from, {
          video: result.buffer,
          mimetype: result.mimetype,
          fileName: result.fileName,
          caption: TEXT.convertedAnimatedStickerTo,
        }, { quoted: m });
      }

      return await sock.sendMessage(m.from, {
        image: result.buffer,
        mimetype: result.mimetype,
        fileName: result.fileName,
        caption: TEXT.convertedStickerToImage,
      }, { quoted: m });
    } catch (err) {
      console.error('[PLUGIN ERROR] sticker-to-media conversion failed:', err);
      return await m.reply.error(fill(TEXT.couldNotConvertThat, { error: err.message }));
    }
  },
};
