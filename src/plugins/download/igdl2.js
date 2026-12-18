import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Download Instagram media from a link.',
  httpErrorStatus: 'HTTP error! Status: {status}',
  howToUseEnter: '# How to use\n\n> Enter an Instagram URL to download the content\n\n# Example\n> *{prefix}{command} https://www.instagram.com/*',
  failed: 'Failed to get content from Instagram~',
  mediaFetch: 'media fetch {mediaResStatus}',
  mediaOf: 'Media {i} of {count}',
  downloaded: 'Downloaded',
  thereWasAnError: 'There was an error getting the IG media~',
};

async function igdl(url) {
  const res = await fetch('https://vdraw.ai/api/v1/instagram/ins-info', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, type: 'video' }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(fill(TEXT.httpErrorStatus, { status: res.status }));
  const json = await res.json();
  return json?.data;
}

const IG_REGEX = /(https?:\/\/(?:www\.)?instagram\.com\/(p|reel)\/[a-zA-Z0-9_-]+\/?)/;

export default {
  name: 'igdl2',
  aliases: ['instagdramdl'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix, commandName }) => {
    const cmd = commandName || 'igdl2';
    const input = m.quoted?.text || (args || []).join(' ').trim();
    const parseUrl = input.match(IG_REGEX)?.[0];
    if (!parseUrl) {
      return m.reply(fill(TEXT.howToUseEnter, { prefix: prefix, command: cmd }));
    }
    try {
      const res = await igdl(parseUrl);
      if (!res || res.error) throw new Error(TEXT.failed);
      const result = res.info || [];
      if (!result.length) throw new Error(TEXT.failed);
      if (res.media_type === 'photo') {
        for (let i = 0; i < result.length; i++) {
          const mediaRes = await fetch(result[i].url, {
            headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.instagram.com/' },
            signal: AbortSignal.timeout(60000),
          });
          if (!mediaRes.ok) throw new Error(fill(TEXT.mediaFetch, { mediaResStatus: mediaRes.status }));
          const buffer = Buffer.from(await mediaRes.arrayBuffer());
          await sock.sendMessage(m.from, { image: buffer, caption: result.length > 1 ? fill(TEXT.mediaOf, { i: i + 1, count: result.length }) : TEXT.downloaded }, { quoted: m });
          await new Promise((r) => setTimeout(r, 1200));
        }
      } else {
        const mediaRes = await fetch(result[0].url, {
          headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.instagram.com/' },
          signal: AbortSignal.timeout(60000),
        });
        if (!mediaRes.ok) throw new Error(fill(TEXT.mediaFetch, { mediaResStatus: mediaRes.status }));
        const buffer = Buffer.from(await mediaRes.arrayBuffer());
        await sock.sendMessage(m.from, { video: buffer, mimetype: 'video/mp4', caption: TEXT.downloaded }, { quoted: m });
      }
    } catch (err) {
      console.error('[igdl2] Instagram Error:', err.message);
      return m.reply(TEXT.thereWasAnError);
    }
  },
};
