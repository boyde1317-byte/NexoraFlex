import { Sticker, StickerTypes } from 'wa-sticker-formatter';
import brand from '../../../config/brand.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Turn an image or short video (under 10s) into a sticker.',
  sendOrReplyTo: 'Send or reply to media to turn it into a sticker.',
  videoMustBeUnder: 'Video must be under 10 seconds long.',
  couldNotDownloadThat: 'Could not download that media: {error}',
  failed: 'Failed to create sticker: {error}',
};

export default {
  name: 'stickergif',
  aliases: [],
  category: 'media',
  description: TEXT.description,
  cooldown: 4000,
  execute: async ({ sock, m, args }) => {
    const text = args.join(' ');
    const q = m.quoted ? m.quoted : m;
    const mime = (q.msg || q).mimetype || '';
    const type = q.type || (m.quoted ? m.quoted.type : m.type) || '';

    const isMedia = /image|video|webp/.test(mime) || type === 'imageMessage' || type === 'videoMessage' || type === 'stickerMessage';
    if (!isMedia) {
      return m.reply(TEXT.sendOrReplyTo);
    }

    const seconds = q.msg?.seconds || q.seconds || 0;
    if (seconds > 10) {
      return m.reply(TEXT.videoMustBeUnder);
    }

    let media;
    try {
      media = await q.download();
    } catch (err) {
      return m.reply.error(fill(TEXT.couldNotDownloadThat, { error: err.message }));
    }
    if (!media?.length) return m.reply(TEXT.sendOrReplyTo);

    let packName = brand.name || 'NEXORA MD';
    let authorName = brand.creator || 'moonson';
    if (text) {
      const [pack, author] = text.split(/[,|\-+&]/);
      if (pack?.trim()) packName = pack.trim();
      if (author?.trim()) authorName = author.trim();
    }

    const isVideo = /video/.test(mime) || type === 'videoMessage';
    try {
      const sticker = new Sticker(media, {
        pack: packName,
        author: authorName,
        type: StickerTypes.FULL,
        quality: isVideo ? 50 : 70,
      });
      const stickerBuffer = await sticker.toBuffer();
      await sock.sendMessage(m.from, { sticker: stickerBuffer }, { quoted: m });
    } catch (err) {
      console.error('[stickergif] sticker conversion failed:', err);
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  },
};
