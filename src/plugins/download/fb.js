import { withReactionStatus } from '../../lib/cosmetics.js';
import { facebookDownload, isUrl } from '../../lib/downloader.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { richEnabled, sendDescriptionCard } from '../../lib/richContent.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Downloads a Facebook video.',
  usage: 'Usage: `{prefix}fb <facebook video url>`\n\nExample: `{prefix}fb https://www.facebook.com/watch/?v=123`',
  facebookDownloaderTitle: 'FACEBOOK DOWNLOADER',
  fetching: 'Fetching Facebook video',
  gotItSendingVideo: 'Got it! Sending {quality} video...',
  facebookVideo: '🎬 *Facebook Video* ({quality})',
  facebook: '📥 {formats} · Facebook',
  titleLineResult: '{titleLine}\n{detailLine}',
  facebookVideoTitle: 'Facebook Video ({quality})',
  mdByAizenFooter: '© NEXORA MD by Aizen',
};

export default {
  name: 'fb',
  aliases: ['facebook', 'fbdl'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const url = args[0]?.trim();

    if (!url || !isUrl(url)) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.facebookDownloaderTitle
      );
    }

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start(TEXT.fetching);
      try {
        const data = await facebookDownload(url);
        const best = data.hd || data.sd;
        const quality = data.hd ? 'HD' : 'SD';
        await progress.done(fill(TEXT.gotItSendingVideo, { quality: quality }));

        const formats = [data.hd && 'HD', data.sd && 'SD'].filter(Boolean).join(' + ');

        // The video carries its title; the description follows as a
        // description card with a tappable source card. Without rich
        // cards the whole description rides the video caption.
        const titleLine = data.title ? `🎬 *${data.title}*` : fill(TEXT.facebookVideo, { quality: quality });
        const detailLine = fill(TEXT.facebook, { formats: formats || quality });
        const rich = richEnabled();

        await sock.sendMessage(m.from, {
          video: { url: best },
          caption: rich ? titleLine : fill(TEXT.titleLineResult, { titleLine: titleLine, detailLine: detailLine }),
        }, { quoted: m });

        if (rich) {
          const carded = await sendDescriptionCard(sock, m.from, m, {
            text: detailLine,
            entity: {
              title: data.title || fill(TEXT.facebookVideoTitle, { quality: quality }),
              url,
            },
            footer: TEXT.mdByAizenFooter,
          });
          if (!carded) await sock.sendMessage(m.from, { text: detailLine }, { quoted: m });
        }
      } catch (err) {
        await m.reply.error(fill(strings.common.failedAction, { action: 'Facebook download', error: err.message }));
        throw err;
      }
    });
  },
};
