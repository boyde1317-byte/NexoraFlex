import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Download TikTok videos or search for one.',
  mediaFetch: 'media fetch {status}',
  failed: 'Failed to get data from TikTok.',
  tiktokDownloaderTitleRegion: '# *TIKTOK DOWNLOADER*\n\n> *Title*: {title}\n> *Region*: {region}\n> *Duration*: {formatDuration}\n> *Views*: {formatNumber}\n> *Comments*: {formatNumber2}\n> *Share*: {formatNumber3}\n> *Uploader*: {nickname}\n\nSending.....',
  notFound: 'Music not found, only sending the media.',
  notFound2: 'Video not found for search "{input}".',
  tiktokPlayerTitleRegion: '# *TIKTOK PLAYER*\n\n> *Title:* {videoTitle}\n> *Region:* {region}\n> *Duration:* {formatDuration}\n> *Views:* {formatNumber}\n> *Comments:* {formatNumber2}\n> *Share:* {formatNumber3}\n> *Uploader:* {nickname}',
  tiktokDownloaderSearchQuery: '*TIKTOK DOWNLOADER*\n> _*• Search:*_ `{prefix}{command} [query]`\n> _*• Download:*_ `{prefix}{command} [link]`\n\n*E X A M P L E:*\n> *• {prefix}{command}* cosplayer\n> *• {prefix}{command}* `https://vt.tiktok.com/xxxxx`',
  anErrorOccurredWhile: 'An error occurred while processing the request',
};

const TIKTOK_REGEX = /(https:\/\/(vt|vm)\.tiktok\.com\/[^\s]+|https:\/\/www\.tiktok\.com\/@[\w.-]+\/video\/\d+)/;

function formatNumber(number) {
  return Number(number || 0).toLocaleString();
}

function formatDuration(seconds) {
  if (!seconds) return '00:00';
  const min = Math.floor(seconds / 60).toString().padStart(2, '0');
  const sec = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${min}:${sec}`;
}

async function fetchBuffer(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(fill(TEXT.mediaFetch, { status: res.status }));
  return Buffer.from(await res.arrayBuffer());
}

export default {
  name: 'tiktokdl',
  aliases: [],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix, commandName }) => {
    const cmd = commandName || 'tiktokdl';
    const input = m.quoted?.text || (args || []).join(' ').trim();
    try {
      const parseUrl = input.match(TIKTOK_REGEX)?.[0];
      if (parseUrl) {
        await m.react('🔁');
        const res = await (await fetch(`https://www.tikwm.com/api/?url=${encodeURIComponent(parseUrl)}&hd=1`, {
          signal: AbortSignal.timeout(30000),
        })).json();
        if (!res || !res.data) throw new Error(TEXT.failed);
        const data = res.data;
        await m.reply(fill(TEXT.tiktokDownloaderTitleRegion, { title: data.title, region: data.region, formatDuration: formatDuration(data.duration), formatNumber: formatNumber(data.play_count), formatNumber2: formatNumber(data.comment_count), formatNumber3: formatNumber(data.share_count), nickname: data.author?.nickname || data.author?.unique_id }));
        if (data.images && data.images.length > 0) {
          for (const img of data.images) {
            const buf = await fetchBuffer(img);
            await sock.sendMessage(m.from, { image: buf }, { quoted: m });
          }
        } else {
          const buf = await fetchBuffer(data.play);
          await sock.sendMessage(m.from, { video: buf, mimetype: 'video/mp4' }, { quoted: m });
        }
        if (data.music_info?.play) {
          const audio = await fetchBuffer(data.music_info.play);
          await sock.sendMessage(m.from, {
            audio,
            mimetype: 'audio/mpeg',
            fileName: `${data.title || 'tiktok'}.mp3`,
          }, { quoted: m });
        } else {
          await m.reply(TEXT.notFound);
        }
      } else if (input) {
        const search = await (await fetch(`https://www.tikwm.com/api/feed/search?keywords=${encodeURIComponent(input)}&count=1&cursor=0&web=1&hd=1`, {
          signal: AbortSignal.timeout(30000),
        })).json();
        const video = search?.data?.videos?.[0];
        if (!video) throw new Error(fill(TEXT.notFound2, { input: input }));
        const caption = fill(TEXT.tiktokPlayerTitleRegion, { videoTitle: video.title, region: video.region, formatDuration: formatDuration(video.duration), formatNumber: formatNumber(video.play_count), formatNumber2: formatNumber(video.comment_count), formatNumber3: formatNumber(video.share_count), nickname: video.author?.nickname || video.author?.unique_id });
        const buf = await fetchBuffer(`https://www.tikwm.com${video.play}`);
        await sock.sendMessage(m.from, { video: buf, mimetype: 'video/mp4', caption }, { quoted: m });
      } else {
        return m.reply(fill(TEXT.tiktokDownloaderSearchQuery, { prefix: prefix, command: cmd }));
      }
    } catch (err) {
      console.error('[tiktokdl]', err);
      return m.reply(TEXT.anErrorOccurredWhile);
    }
  },
};
