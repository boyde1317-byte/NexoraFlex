import { withReactionStatus} from '../../lib/cosmetics.js';
import { baileysBridge } from '../../core/baileysBridge.js';
import capabilities from '../../core/capabilities.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import brand from '../../../config/brand.js';

import { twitterDownload, isUrl} from '../../lib/downloader.js';
import { DownloadProgress} from '../../lib/downloader.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Downloads a video from an X/Twitter post.',
  usage: 'Usage: `{prefix}twitter <url>`\n\nExample: `{prefix}twitter https://x.com/user/status/xxxxxx`',
  xTwitterDownloaderTitle: 'X / TWITTER DOWNLOADER',
  fetching: 'Fetching X/Twitter video',
  gotItSendingVideo: 'Got it! Sending video...',
  footer: '© {botName}',
  titleResult: '🎬 *{title}*',
  xTwitterVideo: '🎬 X / Twitter Video',
};

export default {
  name: 'twitter',
  aliases: ['x', 'twdl', 'xdl'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p   = prefix || '.';
    const url = args[0]?.trim();
    if (!url || !isUrl(url)) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.xTwitterDownloaderTitle
      );
    }

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start(TEXT.fetching);
      try {
        const data = await twitterDownload(url);
        await progress.done(TEXT.gotItSendingVideo);

        const title = (data.title || TEXT.xTwitterVideo).slice(0, 60);

        // ── Rich tier: 🎬 inline video + stats table (.testrich
        //    "v2vidtable" pattern, device-verified) — native reel player
        //    with a stats table beneath it in one card. ──
        if (capabilities.richResponse) {
          try {
            await baileysBridge.sendInlineVideoStats(sock, m.from, {
              video: {
                title:        title,
                thumbnailUrl: ASSET_URLS.thumbnail,
                videoUrl:     data.url,
              },
              tableHeaders: ['Metric', 'Value'],
              tableRows: [
                ['Source', 'X / Twitter'],
                ['Title',  title.slice(0, 28)],
                ['Type',   'Video (original)'],
              ],
              headerText: TEXT.xTwitterVideo,
              footer: brand.copyright || fill(TEXT.footer, { botName: brand.name }),
            }, { quoted: m });
            return;
          } catch (err) {
            console.warn('[twitter] inline video stats failed, plain fallback:', err.message);
          }
        }

        
        await sock.sendMessage(m.from, {
          video:   { url: data.url },
          caption: data.title ? fill(TEXT.titleResult, { title: data.title }) : TEXT.xTwitterVideo,
        }, { quoted: m });
      } catch (err) {
        await m.reply.error(fill(strings.common.failedAction, { action: 'Twitter download', error: err.message }));
        throw err;
      }
    });
  }
};
