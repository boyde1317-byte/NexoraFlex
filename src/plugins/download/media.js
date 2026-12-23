import { withReactionStatus} from '../../lib/cosmetics.js';

import { youtubeVideoFile, youtubeAudioBuffer, tiktokDownload, instagramDownload, facebookDownload, twitterDownload, spotifyDownload, isUrl, downloadMediaBuffer, whatsappAudioBuffer, sniffIsVideo, pinterestPin } from '../../lib/downloader.js';
import { DownloadProgress} from '../../lib/downloader.js';
import { ytdlpDownload, cleanupDownload } from '../../lib/ytdlp.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Smart downloader: send a public URL by itself or use the dl command.',
  anotherMediaDownloadIs: 'another media download is already in progress; please wait for it to finish',
  theFileIsMb: 'That file is {sizeMb} MB. The limit is {max} MB.',
  audio: 'Audio',
  video: 'Video',
  ready: '{downloadTitle} ready!',
  ytDlpCouldNot: 'yt-dlp could not download that URL',
  usage: 'Usage: `{prefix}dl <url>` or send a URL by itself\n\nAuto-detects specialized routes for YouTube, TikTok, Instagram, Facebook, X/Twitter, Spotify, and Pinterest. YouTube search/metadata uses YouTube.js; direct media downloads use the appropriate media extractor. Every other public URL is passed to the generic supported-site catalog.\n\nExamples:\n• `{prefix}dl https://youtu.be/dQw4w9WgXcQ`\n• Send `https://youtu.be/dQw4wWgXcQ` by itself\n• `{prefix}dl audio https://youtube.com/watch?v=xxx` — force audio\n• `{prefix}dl https://example-video-site.com/video` — generic fallback',
  smartDownloaderTitle: 'SMART DOWNLOADER',
  downloading: 'Downloading from {platform}',
  youTubeVideo: 'YouTube Video',
  videoTitleResult: '🎬 *{videoTitle}*{author}',
  gotItSendingVideo: 'Got it! Sending video...',
  tikTokVideo: 'TikTok Video',
  noWatermark: '🎬 *{title}*\n_No watermark_',
  foundItemSending: 'Found {count} item{items}. Sending...',
  instagramDownloadItems: '📥 *Instagram Download* ({count} items)',
  itemOf: '📥 Item {i} of {count}',
  gotItSendingVideo2: 'Got it! Sending {quality} video...',
  facebookVideo: '🎬 *Facebook Video* ({quality})',
  titleResult: '🎬 *{title}*',
  xTwitterVideo: '🎬 X / Twitter Video',
  gotItSendingAudio: 'Got it! Sending audio...',
  foundImageSending: 'Found {count} image{images}. Sending...',
  pinterest: '📌 *Pinterest*',
  failed: '{platform} download failed; generic yt-dlp fallback also failed: {fallbackErrorMessage}',
  failed2: 'generic yt-dlp download failed: {error}',
  timeoutAudio: 'WhatsApp timed out while sending the audio.',
  timeoutVideo: 'WhatsApp timed out while sending the video.',
  timeoutFile: 'WhatsApp timed out while sending the file.',
  videoTooLargeAudio: '⚠️ Video too large to send — sending the audio instead 🎵',
  videoFailedAudio: '⚠️ Could not get the video — sending the audio instead 🎵',
};

function detectPlatform(url) {
  const lower = url.toLowerCase();
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('tiktok.com') || lower.includes('vt.tiktok.com')) return 'tiktok';
  if (lower.includes('instagram.com')) return 'instagram';
  if (lower.includes('facebook.com') || lower.includes('fb.watch')) return 'facebook';
  if (lower.includes('twitter.com') || lower.includes('x.com')) return 'twitter';
  if (lower.includes('spotify.com')) return 'spotify';
  if (lower.includes('pinterest.com') || lower.includes('pin.it')) return 'pinterest';
  return null;
}

// No size cap by default: 60 MB+ sends go through fine on device. Set
// DL_MAX_MB to impose a ceiling (0 or unset means unlimited).
const MAX_GENERIC_BYTES = Number(process.env.DL_MAX_MB || 0) * 1024 * 1024;
const SEND_TIMEOUT_MS = 180000;
let genericDownloadBusy = false;

function withTimeout(promise, timeoutMs, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(message);
      error.code = 'SEND_TIMEOUT';
      reject(error);
    }, timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Download any yt-dlp-supported URL and buffer it before deleting its temp dir. */
async function sendGenericYtdlp({ sock, m, url, mode, progress }) {
  if (genericDownloadBusy) {
    throw new Error(TEXT.anotherMediaDownloadIs);
  }
  genericDownloadBusy = true;
  const attempts = mode === 'audio' ? ['audio'] : mode === 'video' ? ['video'] : ['video', 'audio'];
  let lastError;

  try {
    for (const attempt of attempts) {
      let download;
      try {
        download = await ytdlpDownload(url, { mode: attempt, maxHeight: 720 });
        if (MAX_GENERIC_BYTES && download.sizeBytes > MAX_GENERIC_BYTES) {
          throw new Error(fill(TEXT.theFileIsMb, { sizeMb: (download.sizeBytes / 1024 / 1024).toFixed(0), max: MAX_GENERIC_BYTES / 1024 / 1024 }));
        }
        if (attempt === 'audio') {
          await withTimeout(sock.sendMessage(m.from, {
            audio: { url: download.file },
            mimetype: download.mimetype || 'audio/mpeg',
            ptt: false,
          }, { quoted: m }), SEND_TIMEOUT_MS, TEXT.timeoutAudio);
        } else {
          const caption = `🎬 *${download.title || 'Video'}*${download.author ? `\n👤 ${download.author}` : ''}`;
          try {
            await withTimeout(sock.sendMessage(m.from, {
              video: { url: download.file },
              mimetype: download.mimetype || 'video/mp4',
              caption,
            }, { quoted: m }), SEND_TIMEOUT_MS, TEXT.timeoutVideo);
          } catch (err) {
            // Large videos can be refused on the video channel; the document
            // channel takes the same file with a far higher ceiling.
            if (err.code === 'SEND_TIMEOUT') throw err;
            console.warn('[dl] video send failed, retrying as document:', err.message);
            await withTimeout(sock.sendMessage(m.from, {
              document: { url: download.file },
              mimetype: download.mimetype || 'video/mp4',
              fileName: `${(download.title || 'video').slice(0, 60)}.mp4`,
              caption,
            }, { quoted: m }), SEND_TIMEOUT_MS, TEXT.timeoutFile);
          }
        }
        await progress.done(fill(TEXT.ready, { downloadTitle: download.title || (attempt === 'audio' ? TEXT.audio : TEXT.video) }));
        return;
      } catch (err) {
        if (err.code === 'SEND_TIMEOUT') throw err;
        lastError = err;
      } finally {
        if (download?.dir) await cleanupDownload(download.dir);
      }
    }
  } finally {
    genericDownloadBusy = false;
  }

  throw lastError || new Error(TEXT.ytDlpCouldNot);
}

export default {
  name: 'download',
  aliases: ['dl', 'autodl'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';

    // Parse: optional "audio"/"video" mode prefix, then URL
    let mode = 'auto';
    let url = null;
    for (const arg of args) {
      const lower = arg.toLowerCase();
      if (lower === 'audio' || lower === 'video') mode = lower;
      else if (isUrl(arg)) url = arg.trim();
    }

    if (!url) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.smartDownloaderTitle
      );
    }

    const platform = detectPlatform(url) || 'generic';

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start(fill(TEXT.downloading, { platform: platform }));
      try {
        switch (platform) {
          
          case 'generic': {
            await sendGenericYtdlp({ sock, m, url, mode, progress });
            break;
          }

          
          case 'youtube': {
            // Video first (auto/video): download the file, don't hand
            // WhatsApp a raw googlevideo URL — WhatsApp fetches those from
            // its own servers and Google throttles them, so the video
            // arrived with a title and thumbnail but wouldn't play.
            // Auto mode falls back to audio when the video can't be had.
            let videoError = null;
            if (mode !== 'audio') {
              let video = null;
              try {
                video = await youtubeVideoFile(url);
                await progress.done(`✅ ${video.title || 'Video ready'}!`);
                await sock.sendMessage(m.from, {
                  video: { url: video.filePath },
                  mimetype: 'video/mp4',
                  caption: fill(TEXT.videoTitleResult, { videoTitle: video.title || TEXT.youTubeVideo, author: video.author ? `\n👤 ${video.author}` : '' }),
                }, { quoted: m });
                break;
              } catch (err) {
                if (mode === 'video') throw err; // explicit video request: fail loudly
                videoError = err; // auto mode: audio below, but never silently
              } finally {
                if (video) await video.cleanup();
              }
            }
            // Audio path (mode 'audio', or auto fallback when video failed).
            // youtubeAudioBuffer runs yt-dlp first and only then the hosted
            // route: going straight to the hosted mp3 route was why a healthy
            // yt-dlp still surfaced as "No audio stream available".
            const audio = await youtubeAudioBuffer(url);
            await progress.done(`✅ ${audio.title || 'Audio ready'}!`);
            if (videoError) {
              // Never swap video for audio silently (progress.done is a
              // no-op, so this must be a real message).
              await sock.sendMessage(m.from, {
                text: /too large/i.test(videoError.message || '') ? TEXT.videoTooLargeAudio : TEXT.videoFailedAudio,
              }, { quoted: m });
            }
            await sock.sendMessage(m.from, {
              audio: audio.buffer,
              mimetype: audio.mimetype || 'audio/mpeg',
              ptt: false,
            }, { quoted: m });
            break;
          }

          
          case 'tiktok': {
            const data = await tiktokDownload(url);
            await progress.done(TEXT.gotItSendingVideo);
            await sock.sendMessage(m.from, {
              video: { url: data.video },
              caption: fill(TEXT.noWatermark, { title: data.title || TEXT.tikTokVideo }),
            }, { quoted: m });
            break;
          }

          
          case 'instagram': {
            const items = await instagramDownload(url);
            await progress.done(fill(TEXT.foundItemSending, { count: items.length, items: items.length !== 1 ? 's' : '' }));
            for (let i = 0; i < Math.min(items.length, 10); i++) {
              const item = items[i];
              // Token links have no extension and answer octet-stream, so
              // the old `.mp4`/resolution check sent every reel as an image.
              const isVideo = await sniffIsVideo(item.url);
              const caption = i === 0 ? fill(TEXT.instagramDownloadItems, { count: items.length }) : fill(TEXT.itemOf, { i: i + 1, count: items.length });
              if (isVideo) {
                await sock.sendMessage(m.from, { video: { url: item.url }, caption }, { quoted: i === 0 ? m : undefined });
              } else {
                await sock.sendMessage(m.from, { image: { url: item.url }, caption }, { quoted: i === 0 ? m : undefined });
              }
            }
            break;
          }

          
          case 'facebook': {
            const data = await facebookDownload(url);
            const best = data.hd || data.sd;
            const quality = data.hd ? 'HD' : 'SD';
            await progress.done(fill(TEXT.gotItSendingVideo2, { quality: quality }));
            await sock.sendMessage(m.from, {
              video: { url: best },
              caption: fill(TEXT.facebookVideo, { quality: quality }),
            }, { quoted: m });
            break;
          }

          
          case 'twitter': {
            const data = await twitterDownload(url);
            await progress.done(TEXT.gotItSendingVideo);
            await sock.sendMessage(m.from, {
              video: { url: data.url },
              caption: data.title ? fill(TEXT.titleResult, { title: data.title }) : TEXT.xTwitterVideo,
            }, { quoted: m });
            break;
          }

          
          case 'spotify': {
            const data = await spotifyDownload(url);
            await progress.done(TEXT.gotItSendingAudio);
            const raw = await downloadMediaBuffer(data.url, { timeoutMs: 90000 });
            const playable = await whatsappAudioBuffer(raw.buffer, raw.mimetype);
            await sock.sendMessage(m.from, {
              audio: playable.buffer,
              mimetype: playable.mimetype,
              ptt: false,
            }, { quoted: m });
            break;
          }

          
          case 'pinterest': {
            // A pin link is not a search keyword — /pinterest searches, so it
            // answered with unrelated pins. Extract the pin's own image.
            const images = await pinterestPin(url);
            await progress.done(fill(TEXT.foundImageSending, { count: images.length, images: images.length !== 1 ? 's' : '' }));
            for (const [i, img] of images.slice(0, 10).entries()) {
              await sock.sendMessage(m.from, {
                image: { url: img },
                caption: i === 0 ? TEXT.pinterest : undefined,
              }, { quoted: i === 0 ? m : undefined });
            }
            break;
          }
        }
      } catch (err) {
        if (platform !== 'generic') {
          try {
            await sendGenericYtdlp({ sock, m, url, mode, progress });
            return;
          } catch (fallbackError) {
            await progress.fail(fill(TEXT.failed, { platform: platform, fallbackErrorMessage: fallbackError.message }));
            return;
          }
        }
        await progress.fail(fill(TEXT.failed2, { error: err.message }));
      }
    });
  }
};
