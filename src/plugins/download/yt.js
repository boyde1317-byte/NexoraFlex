import { withReactionStatus } from '../../lib/cosmetics.js';
import {
  youtubeSearch,
  youtubeAudioBuffer,
  youtubeDownload,
  whatsappAudioBuffer,
  isUrl,
} from '../../lib/downloader.js';
import { richEnabled, sendDescriptionCard } from '../../lib/richContent.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Download YouTube audio or video by search or link.',
  noVideoStreamAvailable: 'No video stream available for that link.',
  thatVideoIsMb: 'That video is {sizeMb} MB — too heavy to send over WhatsApp. Try `.yt` for the audio, or a shorter link.',
  theVideoStreamLink: 'The video stream link expired before it could be sent. Please try again.',
  titleLineResult: '{titleLine}\n{detailLine}',
  youTubeVideoTitle: 'YouTube Video',
  usage: '*Example:*\n{prefix}{command} https://youtu.be/xxx\n{prefix}{command} latest dj',
  notFound: 'Not found: {query}',
};

const MAX_VIDEO_BYTES = 64 * 1024 * 1024;

async function sendAudio({ sock, m, url, prefix }) {
  const audio = await youtubeAudioBuffer(url);
  const metaParts = [
    `🎵 *${audio.title || 'YouTube Audio'}*`,
    audio.author ? `👤 ${audio.author}` : null,
    audio.duration ? `⏱️ ${audio.duration}` : null,
  ].filter(Boolean).join('\n');

  const playable = await whatsappAudioBuffer(audio.buffer, audio.mimetype);

  await sock.sendMessage(m.from, {
    audio: playable.buffer,
    mimetype: playable.mimetype,
    ptt: false,
  }, { quoted: m });

  return metaParts;
}

async function sendVideo({ sock, m, url }) {
  const data = await youtubeDownload(url, { preferMp4: true });
  if (!data.mp4) throw new Error(TEXT.noVideoStreamAvailable);

  let videoUrl = data.mp4;
  const probe = async (target) => {
    try {
      const res = await fetch(target, { method: 'HEAD', signal: AbortSignal.timeout(8000) });
      if (!res.ok) return { live: false, bytes: 0 };
      return { live: true, bytes: Number(res.headers.get('content-length') || 0) };
    } catch (_) {
      return { live: false, bytes: 0 };
    }
  };

  const head = await probe(videoUrl);
  if (head.live && head.bytes > MAX_VIDEO_BYTES) {
    throw new Error(fill(TEXT.thatVideoIsMb, { sizeMb: (head.bytes / 1024 / 1024).toFixed(0) }));
  }
  if (!head.live) {
    const retry = await youtubeDownload(url, { preferMp4: true }).catch(() => null);
    const retryHead = retry?.mp4 ? await probe(retry.mp4) : { live: false };
    if (retryHead.live) videoUrl = retry.mp4;
    else throw new Error(TEXT.theVideoStreamLink);
  }

  // The video carries its title; the description follows as a description
  // card with a tappable source card. Without rich cards the whole
  // description rides the video caption.
  const titleLine  = `🎬 *${data.title || 'YouTube Video'}*`;
  const detailLine = [data.author ? `👤 ${data.author}` : null, '📥 YouTube']
    .filter(Boolean).join('\n');
  const rich = richEnabled();

  await sock.sendMessage(m.from, {
    video: { url: videoUrl },
    caption: rich ? titleLine : fill(TEXT.titleLineResult, { titleLine: titleLine, detailLine: detailLine }),
  }, { quoted: m });

  if (rich) {
    const carded = await sendDescriptionCard(sock, m.from, m, {
      text: detailLine,
      entity: {
        title: data.title || TEXT.youTubeVideoTitle,
        subtitle: data.author || undefined,
        url,
      },
    });
    if (!carded) await sock.sendMessage(m.from, { text: detailLine }, { quoted: m });
  }
}

export default {
  name: 'yt',
  aliases: ['ytaudio', 'ytvideo'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix, commandName }) => {
    const p = prefix || '.';
    const command = String(commandName || 'yt').toLowerCase();
    const isVideo = command === 'ytvideo';
    const q = args.join(' ').trim();

    if (!q) {
      return m.reply(
        fill(TEXT.usage, { prefix: p, command: command })
      );
    }

    await withReactionStatus(m, async () => {
      await sock.sendMessage(m.from, { react: { text: '🕕', key: m.key } });
      try {
        let url = q;
        if (!isUrl(q)) {
          const results = await youtubeSearch(q);
          if (!results.length) return m.reply(fill(TEXT.notFound, { query: q }));
          url = results[0].url;
        }
        if (isVideo) {
          await sendVideo({ sock, m, url });
        } else {
          await sendAudio({ sock, m, url, prefix: p });
        }
        await sock.sendMessage(m.from, { react: { text: '✅', key: m.key } });
      } catch (e) {
        await sock.sendMessage(m.from, { react: { text: '❌', key: m.key } });
        await m.reply(`❌ ${isVideo ? 'Download failed' : 'Error'}: ${e.message}`);
      }
    });
  },
};
