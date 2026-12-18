import { downloadMediaMessage } from 'baileys';
import { collectGalleryDataUris, sendGalleryCard, GALLERY_LIMITS } from '../../lib/galleryCard.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Swipeable image gallery in one card.',
  usage: 'Usage: {prefix}gallery <url> <url> ...\nor reply to an image with {prefix}gallery\n\nUp to {maxImages} images, {maxKb} KB total.',
  noneOfThoseImages: 'None of those images could be fetched.',
  imageTitle: '{count} image{plural}',
  swipeWithTheArrows: 'swipe with the arrows',
  theGalleryCouldNot: 'The gallery could not be sent (payload over {maxKb} KB or the rich card was refused).',
};

const URL_RE = /^https?:\/\//i;

export default {
  name: 'gallery',
  aliases: ['swipe', 'viewer'],
  category: 'media',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const urls = args.filter((a) => URL_RE.test(a)).slice(0, GALLERY_LIMITS.images);
    const items = [];

    const quotedIsImage =
      m.quoted &&
      (m.quoted.mtype === 'imageMessage' ||
        m.quoted.message?.imageMessage ||
        m.quoted.mimetype?.startsWith('image/'));

    if (quotedIsImage) {
      try {
        const buffer = await downloadMediaMessage(m.quoted, 'buffer', {});
        const mime = m.quoted.mimetype || 'image/jpeg';
        items.push({ uri: `data:${mime};base64,${buffer.toString('base64')}`, size: buffer.length });
      } catch (err) {
        console.warn('[gallery] quoted image failed:', err.message);
      }
    }

    if (!urls.length && !items.length) {
      return await m.reply(
        fill(TEXT.usage, { prefix: p, maxImages: GALLERY_LIMITS.images, maxKb: Math.round(GALLERY_LIMITS.bytes / 1024) })
      );
    }

    const fetched = urls.length ? await collectGalleryDataUris(urls) : [];
    const all = [...items, ...fetched];
    if (!all.length) return await m.reply(TEXT.noneOfThoseImages);

    const sent = await sendGalleryCard(
      sock,
      m.chat,
      {
        title: fill(TEXT.imageTitle, { count: all.length, plural: all.length === 1 ? '' : 's' }),
        hint: TEXT.swipeWithTheArrows,
        items: all,
      },
      { quoted: m }
    );

    if (!sent) {
      return await m.reply(
        fill(TEXT.theGalleryCouldNot, { maxKb: Math.round(GALLERY_LIMITS.bytes / 1024) })
      );
    }
    return sent;
  },
};
