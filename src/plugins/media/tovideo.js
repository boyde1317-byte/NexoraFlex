import { getStickerTarget, stickerToMedia } from '../../lib/stickerMedia.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Convert a sticker to MP4 video.',
  replyToA: 'Reply to a sticker with {prefix}tovideo. Animated stickers are converted to MP4 video.',
  convertedStickerToVideo: '🎞️ Converted sticker to video',
  couldNotConvertThat: 'Could not convert that sticker: {error}',
};

export default {
  name: 'tovideo',
  aliases: ['stickervideo'],
  category: 'media',
  description: TEXT.description,
  cooldown: 4000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    const target = getStickerTarget(m);
    if (!target) return await m.reply(fill(TEXT.replyToA, { prefix: p }));

    try {
      const result = await stickerToMedia(await target.download(), { force: 'video' });
      return await sock.sendMessage(m.from, {
        video: result.buffer,
        mimetype: result.mimetype,
        fileName: result.fileName,
        caption: TEXT.convertedStickerToVideo,
      }, { quoted: m });
    } catch (err) {
      console.error('[PLUGIN ERROR] sticker-to-video conversion failed:', err);
      return await m.reply.error(fill(TEXT.couldNotConvertThat, { error: err.message }));
    }
  },
};
