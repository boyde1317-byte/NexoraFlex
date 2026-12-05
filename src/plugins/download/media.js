/**
 * media.js — Smart auto-detect downloader.
 *
 * Paste any social media URL and the bot figures out which platform it's from
 * and downloads it automatically. No need to remember which command to use.
 *
 * Specialized routes: YouTube, TikTok, Instagram, Facebook, Twitter/X, Spotify, Pinterest.
 * Other public URLs fall through to yt-dlp's full extractor catalog.
 *
 * Usage:
 *   .dl <url>              — auto-detect and download
 *   .dl audio <url>        — force audio-only
 *   .dl video <url>        — force video
 *   <url>                  — same as .dl <url>
 */
import { withReactionStatus} from '../../lib/cosmetics.js';

import { youtubeDownload, youtubeVideoBuffer, tiktokDownload, instagramDownload, facebookDownload, twitterDownload, spotifyDownload, isUrl, downloadMediaBuffer, whatsappAudioBuffer, sniffIsVideo, pinterestPin } from '../../lib/downloader.js';
import { DownloadProgress} from '../../lib/progress.js';
import { ytdlpDownload, cleanupDownload } from '../../lib/ytdlp.js';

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
    throw new Error('another media download is already in progress; please wait for it to finish');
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
          throw new Error(`the file is ${(download.sizeBytes / 1024 / 1024).toFixed(0)} MB; DL_MAX_MB is ${MAX_GENERIC_BYTES / 1024 / 1024} MB`);
        }
        if (attempt === 'audio') {
          await withTimeout(sock.sendMessage(m.from, {
            audio: { url: download.file },
            mimetype: download.mimetype || 'audio/mpeg',
            ptt: false,
          }, { quoted: m }), SEND_TIMEOUT_MS, 'WhatsApp timed out while sending the audio');
        } else {
          const caption = `🎬 *${download.title || 'Video'}*${download.author ? `\n👤 ${download.author}` : ''}`;
          try {
            await withTimeout(sock.sendMessage(m.from, {
              video: { url: download.file },
              mimetype: download.mimetype || 'video/mp4',
              caption,
            }, { quoted: m }), SEND_TIMEOUT_MS, 'WhatsApp timed out while sending the video');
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
            }, { quoted: m }), SEND_TIMEOUT_MS, 'WhatsApp timed out while sending the file');
          }
        }
        await progress.done(`✅ ${download.title || (attempt === 'audio' ? 'Audio' : 'Video')} ready!`);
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

  throw lastError || new Error('yt-dlp could not download that URL');
}

export default {
  name: 'download',
  aliases: ['dl', 'autodl'],
  category: 'download',
  description: 'Smart downloader — send a public URL by itself or use .dl <url>; specialized routes and yt-dlp handle supported platforms.',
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
        `Usage: \`${p}dl <url>\` or send a URL by itself\n\nAuto-detects specialized routes for YouTube, TikTok, Instagram, Facebook, X/Twitter, Spotify, and Pinterest. Every other public URL is passed to yt-dlp's supported-site catalog.\n\nExamples:\n• \`${p}dl https://youtu.be/dQw4w9WgXcQ\`\n• Send \`https://youtu.be/dQw4w9WgXcQ\` by itself\n• \`${p}dl audio https://youtube.com/watch?v=xxx\` — force audio\n• \`${p}dl https://example-video-site.com/video\` — generic yt-dlp fallback`,
        'SMART DOWNLOADER'
      );
    }

    const platform = detectPlatform(url) || 'generic';

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start(`Downloading from ${platform}`);
      try {
        switch (platform) {
          // ── Generic yt-dlp catalog ─────────────────────────────────────
          case 'generic': {
            await sendGenericYtdlp({ sock, m, url, mode, progress });
            break;
          }

          // ── YouTube ──────────────────────────────────────────────────
          case 'youtube': {
            // Video first (auto/video): download the file, don't hand
            // WhatsApp a raw googlevideo URL — WhatsApp fetches those from
            // its own servers and Google throttles them, so the video
            // arrived with a title and thumbnail but wouldn't play.
            // Auto mode falls back to audio when the video can't be had.
            if (mode !== 'audio') {
              try {
                const video = await youtubeVideoBuffer(url);
                await progress.done(`✅ ${video.title || 'Video ready'}!`);
                await sock.sendMessage(m.from, {
                  video: video.buffer,
                  mimetype: 'video/mp4',
                  caption: `🎬 *${video.title || 'YouTube Video'}*${video.author ? `\n👤 ${video.author}` : ''}`,
                }, { quoted: m });
                break;
              } catch (err) {
                if (mode === 'video') throw err; // explicit video request: fail loudly
                // auto mode: fall through to the audio path below
              }
            }
            // Audio path (mode 'audio', or auto fallback when video failed).
            const data = await youtubeDownload(url);
            if (!data.mp3) throw new Error('No audio stream available.');
            await progress.done(`✅ ${data.title || 'Audio ready'}!`);
            // Buffer immediately (these links are short-lived tokens) and
            // normalise the container — the route serves WebM/Opus, and
            // stamping 'audio/mpeg' on it produced unplayable audio.
            const raw = await downloadMediaBuffer(data.mp3, { timeoutMs: 90000 });
            const playable = await whatsappAudioBuffer(raw.buffer, raw.mimetype);
            await sock.sendMessage(m.from, {
              audio: playable.buffer,
              mimetype: playable.mimetype,
              ptt: false,
            }, { quoted: m });
            break;
          }

          // ── TikTok ───────────────────────────────────────────────────
          case 'tiktok': {
            const data = await tiktokDownload(url);
            await progress.done('✅ Got it! Sending video...');
            await sock.sendMessage(m.from, {
              video: { url: data.video },
              caption: `🎬 *${data.title || 'TikTok Video'}*\n_No watermark_`,
            }, { quoted: m });
            break;
          }

          // ── Instagram ────────────────────────────────────────────────
          case 'instagram': {
            const items = await instagramDownload(url);
            await progress.done(`✅ Found ${items.length} item${items.length !== 1 ? 's' : ''}. Sending...`);
            for (let i = 0; i < Math.min(items.length, 10); i++) {
              const item = items[i];
              // Token links have no extension and answer octet-stream, so
              // the old `.mp4`/resolution check sent every reel as an image.
              const isVideo = await sniffIsVideo(item.url);
              const caption = i === 0 ? `📥 *Instagram Download* (${items.length} items)` : `📥 Item ${i + 1} of ${items.length}`;
              if (isVideo) {
                await sock.sendMessage(m.from, { video: { url: item.url }, caption }, { quoted: i === 0 ? m : undefined });
              } else {
                await sock.sendMessage(m.from, { image: { url: item.url }, caption }, { quoted: i === 0 ? m : undefined });
              }
            }
            break;
          }

          // ── Facebook ─────────────────────────────────────────────────
          case 'facebook': {
            const data = await facebookDownload(url);
            const best = data.hd || data.sd;
            const quality = data.hd ? 'HD' : 'SD';
            await progress.done(`✅ Got it! Sending ${quality} video...`);
            await sock.sendMessage(m.from, {
              video: { url: best },
              caption: `🎬 *Facebook Video* (${quality})`,
            }, { quoted: m });
            break;
          }

          // ── Twitter/X ────────────────────────────────────────────────
          case 'twitter': {
            const data = await twitterDownload(url);
            await progress.done('✅ Got it! Sending video...');
            await sock.sendMessage(m.from, {
              video: { url: data.url },
              caption: data.title ? `🎬 *${data.title}*` : '🎬 X / Twitter Video',
            }, { quoted: m });
            break;
          }

          // ── Spotify ──────────────────────────────────────────────────
          case 'spotify': {
            const data = await spotifyDownload(url);
            await progress.done('✅ Got it! Sending audio...');
            const raw = await downloadMediaBuffer(data.url, { timeoutMs: 90000 });
            const playable = await whatsappAudioBuffer(raw.buffer, raw.mimetype);
            await sock.sendMessage(m.from, {
              audio: playable.buffer,
              mimetype: playable.mimetype,
              ptt: false,
            }, { quoted: m });
            break;
          }

          // ── Pinterest ────────────────────────────────────────────────
          case 'pinterest': {
            // A pin link is not a search keyword — /pinterest searches, so it
            // answered with unrelated pins. Extract the pin's own image.
            const images = await pinterestPin(url);
            await progress.done(`✅ Found ${images.length} image${images.length !== 1 ? 's' : ''}. Sending...`);
            for (const [i, img] of images.slice(0, 10).entries()) {
              await sock.sendMessage(m.from, {
                image: { url: img },
                caption: i === 0 ? '📌 *Pinterest*' : undefined,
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
            await progress.fail(`${platform} download failed; generic yt-dlp fallback also failed: ${fallbackError.message}`);
            return;
          }
        }
        await progress.fail(`generic yt-dlp download failed: ${err.message}`);
      }
    });
  }
};
