import { withReactionStatus } from '../../lib/cosmetics.js';
import { tiktokDownload, isUrl } from '../../lib/downloader.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { richEnabled, sendDescriptionCard, sendMediaCarousel } from '../../lib/richContent.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Downloads a TikTok video without the watermark.',
  usage: 'Usage: `{prefix}tiktok <url>`\n\nExample: `{prefix}tiktok https://vt.tiktok.com/xxxxxx`',
  tiktokDownloaderTitle: 'TIKTOK DOWNLOADER',
  fetching: 'Fetching TikTok video',
  gotItSendingVideo: 'Got it! Sending video...',
  gotItPhotoSending: 'Got it! {count} photo{data}. Sending carousel...',
  tikTokPhotoPost: 'TikTok Photo Post',
  title: '📸 {title}',
  slideTitle: 'Slide {i}',
  mdByAizenFooter: '© NEXORA MD by Aizen',
  titleResult: '📸 {title}\n{author}',
  tikTokVideo: '🎬 *TikTok Video*',
  titleLineResult: '{titleLine}\n{detailLine}',
  tikTokVideoTitle: 'TikTok Video',
  noWatermark: TEXT.noWatermark,
};

export default {
  name: 'tiktok',
  aliases: ['tt', 'ttdl'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,

  execute: async ({ m, sock, args, prefix }) => {
    const p   = prefix || '.';
    const url = args[0]?.trim();
    if (!url || !isUrl(url)) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.tiktokDownloaderTitle
      );
    }

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start(TEXT.fetching);
      try {
        const data = await tiktokDownload(url);
        await progress.done(TEXT.gotItSendingVideo);

        
        // Yorumi-MD's TikTok photo dump view). Each slide is its own card
        // with an "Open photo" button; falls back to plain image sends.
        if (data.images?.length) {
          await progress.done(fill(TEXT.gotItPhotoSending, { count: data.images.length, data: data.images.length > 1 ? 's' : '' }));

          const sent = await sendMediaCarousel(sock, m.from, m, {
            title: fill(TEXT.title, { title: (data.title || TEXT.tikTokPhotoPost).slice(0, 80) }),
            images: data.images.map((u, i) => ({ url: u, title: fill(TEXT.slideTitle, { i: i + 1 }) })),
            footer: TEXT.mdByAizenFooter,
          });
          if (sent) return;

          for (const [i, u] of data.images.slice(0, 5).entries()) {
            await sock.sendMessage(m.from, {
              image: { url: u },
              ...(i === 0 ? { caption: fill(TEXT.titleResult, { title: (data.title || TEXT.tikTokPhotoPost).slice(0, 80), author: data.author ? '👤 ' + data.author : '' }) } : {}),
            }, { quoted: m });
          }
          return;
        }

        // The video carries its title; the description follows as a
        // description card with a tappable source card. Without rich cards
        // the whole description rides the video caption.
        const titleLine  = data.title ? `🎬 *${data.title}*` : TEXT.tikTokVideo;
        const detailLine = [data.author ? `👤 ${data.author}` : null, '📥 TikTok · no watermark']
          .filter(Boolean).join('\n');
        const rich = richEnabled();

        await sock.sendMessage(m.from, {
          video: { url: data.video },
          caption: rich ? titleLine : fill(TEXT.titleLineResult, { titleLine: titleLine, detailLine: detailLine }),
        }, { quoted: m });

        if (rich) {
          const carded = await sendDescriptionCard(sock, m.from, m, {
            text: detailLine,
            entity: {
              title: data.title || TEXT.tikTokVideoTitle,
              subtitle: data.author || undefined,
              url,
            },
            footer: TEXT.mdByAizenFooter,
          });
          if (!carded) await sock.sendMessage(m.from, { text: detailLine }, { quoted: m });
        }
      } catch (err) {
        await m.reply.error(fill(strings.common.failedAction, { action: 'TikTok download', error: err.message }));
        throw err;
      }
    });
  }
};
