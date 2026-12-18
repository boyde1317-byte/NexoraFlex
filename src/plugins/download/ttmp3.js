import { withReactionStatus } from '../../lib/cosmetics.js';
import { tiktokDownload, isUrl } from '../../lib/downloader.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Download a TikTok as MP3 audio.',
  failed: 'audio extraction failed',
  audioExtractionTimedOut: 'audio extraction timed out',
  usage: 'Usage: `{prefix}ttmp3 <tiktok url>`\n\nExample: `{prefix}ttmp3 https://vt.tiktok.com/xxxxxx`\nOr reply to a message containing a TikTok link.',
  tiktokMp3Title: 'TIKTOK MP3',
  fetching: 'Fetching TikTok audio',
  gotItSendingAudio: 'Got it! Sending audio...',
};

const MAX_AUDIO = 16 * 1024 * 1024; // WhatsApp media cap

async function contentLength(url) {
  try {
    const h = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(12000) });
    return parseInt(h.headers.get('content-length') || '0', 10);
  } catch (_) { return 0; }
}

async function ffmpegExtract(videoUrl) {
  const { spawn } = await import('child_process');
  const chunks = [];
  const p = spawn('ffmpeg', [
    '-i', videoUrl, '-vn', '-acodec', 'libmp3lame', '-ab', '128k',
    '-f', 'mp3', 'pipe:1',
  ], { stdio: ['ignore', 'pipe', 'ignore'] });
  p.stdout.on('data', (c) => chunks.push(c));
  return new Promise((resolve, reject) => {
    p.on('error', reject);              // ffmpeg not installed
    p.on('close', (code) => code === 0
      ? resolve(Buffer.concat(chunks))
      : reject(new Error(TEXT.failed)));
    setTimeout(() => { p.kill(); reject(new Error(TEXT.audioExtractionTimedOut)); }, 120000).unref?.();
  });
}

export default {
  name: 'ttmp3',
  aliases: ['tmp3', 'ttaudio', 'tiktokmp3'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    let url = args[0]?.trim() || m.quoted?.text?.match(/https?:\/\/\S*tiktok\.com\S*/i)?.[0];

    if (!url || !isUrl(url)) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.tiktokMp3Title
      );
    }

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start(TEXT.fetching);
      try {
        const data = await tiktokDownload(url);
        await progress.done(TEXT.gotItSendingAudio);

        
        if (data.audio) {
          const size = await contentLength(data.audio);
          if (size > MAX_AUDIO) {
            await sock.sendMessage(m.from, {
              document: { url: data.audio },
              fileName: `${(data.title || 'tiktok-audio').replace(/[\\/:*?"<>|]/g, '').slice(0, 60)}.mp3`,
              mimetype: 'audio/mpeg',
            }, { quoted: m });
          } else {
            await sock.sendMessage(m.from, {
              audio: { url: data.audio }, mimetype: 'audio/mpeg', ptt: false,
            }, { quoted: m });
          }
        } else if (data.video) {
          // ── 2. ffmpeg fallback: extract audio from the video ───────────
          const buf = await ffmpegExtract(data.video);
          if (buf.length > MAX_AUDIO) {
            await sock.sendMessage(m.from, {
              document: buf, fileName: 'tiktok-audio.mp3', mimetype: 'audio/mpeg',
            }, { quoted: m });
          } else {
            await sock.sendMessage(m.from, {
              audio: buf, mimetype: 'audio/mpeg', ptt: false,
            }, { quoted: m });
          }
        } else {
          throw new Error('TikTok returned no downloadable media for that link.');
        }

        // ── follow-up info card ───────────────────────────────────────────
        const sent = await mixedCard(sock, m.from, {
          text: `🎵 *${(data.title || 'TikTok Audio').slice(0, 60)}*\n${data.author ? `👤 ${String(data.author).slice(0, 40)}\n` : ''}\n🔊 Extracted from TikTok — no watermark, full quality.`,
          footer: '© NEXORA MD by Aizen',
        }, [
          { kind: 'url',  label: '▶️ Watch Original', value: url },
          { kind: 'copy', label: '📋 Copy Audio Link', value: data.audio || '(extracted locally)' },
        ], { quoted: m });
        if (!sent) {
          await sock.sendMessage(m.from, {
            text: `🎵 *${(data.title || 'TikTok Audio').slice(0, 60)}*${data.author ? `\n👤 ${String(data.author).slice(0, 40)}` : ''}`,
          }, { quoted: m });
        }
      } catch (err) {
        await m.reply.error(`TikTok MP3 failed: ${err.message}`);
        throw err;
      }
    });
  },
};
