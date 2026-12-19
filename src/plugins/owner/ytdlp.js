import { ytdlpInfo, ytdlpExtract } from '../../lib/ytdlp.js';

// Edit text here
const TEXT = {
  description: 'Diagnose yt-dlp: binary, cookies, and a live extraction test.',
};

export default {
  name: 'ytdlp',
  aliases: ['ytdiag'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 5000,
  execute: async ({ m, args }) => {
    const info = await ytdlpInfo();
    const url = args[0] || 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    let test;
    try {
      const r = await ytdlpExtract(url, { timeoutMs: 60000 });
      test = `✅ extract OK: ${r.title} (client ${r.client}, cookies ${r.usedCookies})`;
    } catch (err) {
      test = `❌ extract failed [${err.code || 'ERR'}]: ${err.message}`;
    }
    await m.reply(
      `yt-dlp present: ${info.present}${info.version ? ` (${info.version})` : ''}\n` +
      `cookies configured: ${info.cookies}\n${test}`,
    );
  },
};
