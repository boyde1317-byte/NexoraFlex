import { withReactionStatus} from '../../lib/cosmetics.js';
import { baileysBridge } from '../../core/baileysBridge.js';

import { instagramDownload, isUrl} from '../../lib/downloader.js';
import { insgetInstagramMedia } from '../../lib/insgetInstagram.js';
import { startDeadline } from '../../lib/deadline.js';

/**
 * Sniff the real media type of a direct URL by fetching its first bytes.
 * The API returns token links (d.rapidcdn.app/...) with no file extension
 * and content-type application/octet-stream, so URL/extension heuristics
 * are useless — magic numbers are the only reliable signal.
 */
async function sniffIsVideo(url) {
  try {
    const r = await fetch(url, { headers: { Range: 'bytes=0-15' }, signal: AbortSignal.timeout(12000) });
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    if (ct.startsWith('video/')) return true;
    if (ct.startsWith('image/')) return false;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 12) return false;
    // mp4/mov: 'ftyp' box at offset 4
    if (buf.slice(4, 8).toString('ascii') === 'ftyp') return true;
    // webm/avi etc. ship video/* content-type above; images: FF D8 FF (jpeg),
    // 89 50 4E 47 (png), RIFF....WEBP (webp)
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return false;
    if (buf[0] === 0x89 && buf[1] === 0x50) return false;
    if (buf.slice(0, 4).toString('ascii') === 'RIFF') return false;
    return false;
  } catch (_) {
    // sniff failed — fall back to the legacy URL heuristic
    return /\.mp4(\?|$)/i.test(url);
  }
}
import { DownloadProgress} from '../../lib/progress.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Downloads Instagram posts, reels, and stories.',
  usage: 'Usage: `{prefix}ig <url>`\n\nExample: `{prefix}ig https://www.instagram.com/p/xxxxxx/`',
  instagramDownloaderTitle: 'INSTAGRAM DOWNLOADER',
  fetching: 'Fetching Instagram media',
  backupExtractor: '{primaryErrMessage} (backup extractor: {secondErrMessage})',
  foundItemSending: 'Found {count} item{media}. Sending...',
  instagramVideoOf: '🎬 *Instagram Video* ({sent} of {total})',
  instagramDownload: '📥 *Instagram Download*',
  foundItemSending2: 'Found {count} item{batch}. Sending...',
  instagramImageSwipeThrough: '📥 *Instagram* — {count} image{plural}{videos}\n\n_Swipe through the cards._',
  itemOf: '📸 Item {i} of {count}',
  imagePostFooter: '✦ {count} image post',
  instagramDownloadItemOf: '📥 *Instagram Download* — Item {i} of {count}',
  instagramVideoOf2: '🎬 *Instagram Video* ({i} of {count})',
  scraperRoute: 'the scraper route',
  backupRoute: 'the backup extractor',
};

export default {
  name: 'ig',
  aliases: ['instagram', 'igdl', 'instagramdl', 'instadl', 'igdownload'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p   = prefix || '.';
    const url = args[0]?.trim();
    if (!url || !isUrl(url)) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.instagramDownloaderTitle
      );
    }

    // Bounded command: the two routes together get 75s, then the user hears
    // which route ran out instead of watching reactions spin for minutes.
    const deadline = startDeadline(Number(process.env.IG_COMMAND_BUDGET_MS) || 75000);

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start(TEXT.fetching);
      try {
        let items;
        try {
          deadline.assert(TEXT.scraperRoute);
          items = await instagramDownload(url, { timeout: Math.max(4000, Math.min(9000, deadline.remaining())) });
        } catch (primaryErr) {
          // The tioo /igdl allowance is shared and usually spent (HTTP 401).
          // insget.net keeps its own quota and hands back the bytes, so a dead
          // primary stops being a dead command.
          console.warn('[ig] scraper route failed, trying insget:', primaryErr.message);
          let media;
          try {
            deadline.assert(TEXT.backupRoute);
            media = await insgetInstagramMedia(url, { timeoutMs: deadline.left(45000) });
          } catch (secondErr) {
            throw new Error(fill(TEXT.backupExtractor, { primaryErrMessage: primaryErr.message, secondErrMessage: secondErr.message }));
          }
          await progress.done(fill(TEXT.foundItemSending, { count: media.length, media: media.length !== 1 ? 's' : '' }));
          let sent = 0;
          for (const item of media.slice(0, 10)) {
            if (item.isVideo) {
              await sock.sendMessage(m.from, {
                video: item.buffer,
                mimetype: item.mimetype,
                caption: fill(TEXT.instagramVideoOf, { sent: sent + 1, total: Math.min(media.length, 10) }),
              }, { quoted: sent === 0 ? m : undefined });
            } else {
              await sock.sendMessage(m.from, {
                image: item.buffer,
                mimetype: item.mimetype,
                caption: TEXT.instagramDownload,
              }, { quoted: sent === 0 ? m : undefined });
            }
            sent++;
          }
          return;
        }
        const batch = items.slice(0, 10);
        await progress.done(fill(TEXT.foundItemSending2, { count: batch.length, batch: batch.length !== 1 ? 's' : '' }));

        // Sniff types up front so multi-image posts can ride one native
        // carousel instead of N sequential sends. Videos stay sequential —
        // carousel cards are image-only.
        const typed = [];
        for (const item of batch) {
          typed.push({ ...item, isVideo: await sniffIsVideo(item.url) });
        }
        const images = typed.filter(t => !t.isVideo);
        const videos = typed.filter(t => t.isVideo);

        if (images.length >= 2) {
          
          try {
            await baileysBridge.sendCarousel(sock, m.from, {
              text: fill(TEXT.instagramImageSwipeThrough, { count: images.length, plural: images.length !== 1 ? 's' : '', videos: videos.length ? ` + ${videos.length} video${videos.length !== 1 ? 's' : ''} below` : '' }),
              cards: images.map((img, i) => ({
                caption: fill(TEXT.itemOf, { i: i + 1, count: images.length }),
                footer: fill(TEXT.imagePostFooter, { count: images.length }),
                image: { url: img.url },
              })),
            }, { quoted: m });
          } catch (err) {
            console.warn('[ig] carousel failed, sequential fallback:', err.message);
            for (const [i, img] of images.entries()) {
              await sock.sendMessage(m.from, {
                image: { url: img.url },
                caption: fill(TEXT.instagramDownloadItemOf, { i: i + 1, count: images.length }),
              }, { quoted: i === 0 ? m : undefined });
            }
          }
        } else {
          for (const [i, img] of images.entries()) {
            await sock.sendMessage(m.from, {
              image: { url: img.url },
              caption: TEXT.instagramDownload,
            }, { quoted: m });
          }
        }

        // Videos can't ride the carousel — send them after it.
        for (const [i, vid] of videos.entries()) {
          await sock.sendMessage(m.from, {
            video: { url: vid.url },
            caption: fill(TEXT.instagramVideoOf2, { i: i + 1, count: videos.length }),
          }, { quoted: (images.length < 2 && i === 0) ? m : undefined });
        }
      } catch (err) {
        await m.reply.error(fill(strings.common.failedAction, { action: 'Instagram download', error: err.message }));
        throw err;
      }
    });
  }
};
