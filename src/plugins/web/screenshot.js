import { Providers } from '../../lib/webClient.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Takes a screenshot of any website.',
  usage: 'Usage: `{prefix}screenshot <url>`',
  websiteScreenshotTitle: 'WEBSITE SCREENSHOT',
  screenshot: '📸 *Screenshot*\n🔗 {url}',
  failed: 'Failed to take screenshot: {error}',
};

export default {
  name: 'screenshot',
  aliases: ['ssweb', 'webshot'],
  category: 'web',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    let url = args[0];
    if (!url) return await m.reply.info(fill(TEXT.usage, { prefix: p }), TEXT.websiteScreenshotTitle);
    if (!url.startsWith('http')) url = 'https://' + url;
    
    await m.react('⏳');
    try {
      const buffer = await Providers.screenshot(url);
      
      await sock.sendMessage(m.from, {
        image: buffer,
        caption: fill(TEXT.screenshot, { url: url })
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
