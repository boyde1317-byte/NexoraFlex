import { findViewOnceMedia } from '../../lib/viewOnce.js';
import { downloadViewOnceMedia } from '../../lib/viewOnceDownload.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Reveal a view-once photo or video by replying to it.',
  replyToThe: 'Reply to the image/video you want to view.',
  thisIsNotA: 'This is not a view-once message.',
  thisViewOnceMedia: 'This view-once media could not be recovered. WhatsApp may have withheld the media key, or the original may have expired before it was archived.',
  couldNotRevealThe: 'Could not reveal the media: {error}',
};

export default {
  name: 'readviewonce',
  aliases: ['read', 'rvo'],
  category: 'media',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock }) => {
    if (!m.quoted) {
      return await m.reply(TEXT.replyToThe);
    }
    const found = findViewOnceMedia(m.quoted.message || {});
    if (!found || !found.isViewOnce) {
      return await m.reply(TEXT.thisIsNotA);
    }
    await m.react('⏳');
    try {
      const media = await downloadViewOnceMedia(m, found.msg, sock, {
        command: 'readviewonce',
        mediaType: found.type,
        preferArchive: true,
      });
      if (!media || !media.length) {
        await m.react('❌');
        return await m.reply.error(TEXT.thisViewOnceMedia);
      }
      const caption = found.caption || '';
      let payload;
      if (found.type === 'imageMessage') payload = { image: media, caption };
      else if (found.type === 'videoMessage') payload = { video: media, mimetype: found.msg?.mimetype || 'video/mp4', caption };
      else if (found.type === 'audioMessage' || found.type === 'pttMessage') {
        payload = {
          audio: media,
          mimetype: found.msg?.mimetype || 'audio/ogg; codecs=opus',
          ptt: found.type === 'pttMessage' ? true : (found.msg?.ptt || false),
        };
      } else if (found.type === 'stickerMessage') payload = { sticker: media };
      else payload = { document: media, mimetype: found.msg?.mimetype || 'application/octet-stream', fileName: found.msg?.fileName || 'viewonce', caption };
      await sock.sendMessage(m.from, payload, { quoted: m });
      await m.react('👁️');
    } catch (err) {
      await m.react('❌');
      await m.reply.error(fill(TEXT.couldNotRevealThe, { error: err.message }));
    }
  },
};
