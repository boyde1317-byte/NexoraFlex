import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard, selectMenu } from '../../lib/interactiveKit.js';
import { youtubeSearch, youtubeVideoFile, isUrl } from '../../lib/downloader.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Search & download YouTube video.',
  usage: 'Usage: `{prefix}ytmp4 <search or YouTube URL>`\n\nExample: `{prefix}ytmp4 https://youtu.be/dQw4w9WgXcQ`',
  youtubeVideoTitle: 'YOUTUBE VIDEO',
  downloading: 'Downloading video',
  needItAsAudio: 'Need it as audio instead?',
  mdYouTubeVideoFooter: 'NEXORA MD • YouTube Video',
  getAudio: '🎵 Get Audio',
  downloadAnother: '🎬 Download Another',
  searching: 'Searching YouTube for "{query}"',
  foundResults: 'Found {count} results.',
  resultsFor: '🔎 Results for "{query}":',
  youTubeSearchTitle: 'YouTube Search',
  downloadVideoTitle: '🎬 Download Video',
  downloadAudioTitle: '🎵 Download Audio',
};

const MAX_RESULTS = 5;

export default {
  name: 'ytmp4',
  aliases: ['ytv', 'youtube'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const query = args.join(' ').trim();
    if (!query) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: prefix }),
        TEXT.youtubeVideoTitle
      );
    }

    await withReactionStatus(m, async () => {
      if (isUrl(query)) {
        const progress = new DownloadProgress(sock, m.from, m);
        await progress.start(TEXT.downloading);
        try {
          // Download to a temp file first and send from disk — handing
          // WhatsApp a raw googlevideo URL let its servers fetch a
          // throttled, truncated copy that arrived with a title and
          // thumbnail but wouldn't play. No size cap; the file streams
          // to /tmp so a large video never sits in RAM.
          const video = await youtubeVideoFile(query);

          await progress.done(`✅ ${video.title || 'Video downloaded'}!`);

          const meta = [
            `🎬 *${video.title || 'YouTube Video'}*`,
            video.author ? `👤 ${video.author}` : null,
          ].filter(Boolean).join('\n');

          try {
            await sock.sendMessage(m.from, {
              video: { url: video.filePath },
              mimetype: 'video/mp4',
              caption: meta,
            }, { quoted: m });
          } finally {
            await video.cleanup();
          }
          return await mixedCard(sock, m.from, {
            text: TEXT.needItAsAudio,
            footer: TEXT.mdYouTubeVideoFooter,
          }, [
            { kind: 'action', label: TEXT.getAudio,     cmd: `${prefix}play ${query}` },
            { kind: 'action', label: TEXT.downloadAnother,cmd: `${prefix}ytmp4` },
          ], { quoted: m });
        } catch (err) {
          await progress.fail(fill(strings.common.failedAction, { action: 'Download', error: err.message }));
          throw err;
        }
      }

      // Search mode
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start(fill(TEXT.searching, { query: query }));
      try {
        const results = (await youtubeSearch(query)).slice(0, MAX_RESULTS);
        await progress.done(fill(TEXT.foundResults, { count: results.length }));

        // NOTE: carouselMessage (baileysBridge.sendCarousel) is NOT used here —
        // relayMessage resolves successfully even when the recipient's WA
        // client can't render carouselMessage, so a try/catch around
        // sendCarousel never actually catches the failure (it shows up as
        // "your version of WhatsApp doesn't support it" on their screen).
        // selectMenu (buttonsMessage + single_select) is the reliable path.
        // High-quality display image: first result's YouTube thumbnail
        // (hq720) as the card header, with its title as the header caption.
        // If it's missing, selectMenu falls back to the menu brand image.
        const top = results[0] || {};
        await selectMenu(sock, m.from, {
          text: fill(TEXT.resultsFor, { query: query }),
          title: (top.title || '').slice(0, 60) || TEXT.youTubeSearchTitle,
          subtitle: [top.author, top.duration].filter(Boolean).join(' • '),
          thumbnail: top.thumbnail,
        }, '🎬 Pick a video', [
          {
            title: TEXT.downloadVideoTitle,
            rows: results.map((v, idx) => ({
              id: `${prefix}ytmp4 ${v.url}`,
              title: `${idx + 1}. ${v.title}`.slice(0, 60),
              description: `${v.author || ''} • ${v.duration || ''}`,
            })),
          },
          {
            title: TEXT.downloadAudioTitle,
            rows: results.map((v, idx) => ({
              id: `${prefix}play ${v.url}`,
              title: `${idx + 1}. ${v.title}`.slice(0, 60),
              description: `${v.author || ''} • ${v.duration || ''}`,
            })),
          },
        ], [], { quoted: m });
      } catch (err) {
        await progress.fail(fill(strings.common.failedAction, { action: 'Search', error: err.message }));
        throw err;
      }
    });
  }
};
