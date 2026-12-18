import { Providers } from '../../lib/webClient.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Get HTTP headers for a URL.',
  usage: 'Usage: `{prefix}headers <url>`',
  httpHeadersTitle: 'HTTP HEADERS',
  httpHeaders: '🔍 *HTTP HEADERS*\n🔗 {url}\n\n',
  httpHeadersFooter: 'NEXORA • HTTP Headers',
  copyHeaders: '📋 Copy Headers',
  failed: 'Failed to fetch headers: {error}',
};

export default {
  name: 'headers',
  category: 'web',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    let url = args[0];
    if (!url) return await m.reply.info(fill(TEXT.usage, { prefix: p }), TEXT.httpHeadersTitle);
    if (!url.startsWith('http')) url = 'https://' + url;
    
    try {
      const headers = await Providers.headers(url);
      
      let text = fill(TEXT.httpHeaders, { url: url });
      for (const [key, value] of Object.entries(headers)) {
        text += `*${key}:*\n${value}\n\n`;
      }

      await copyResultCard(sock, m.from, {
        text: text.trim(),
        footer: TEXT.httpHeadersFooter,
        copyLabel: TEXT.copyHeaders,
        copyValue: JSON.stringify(headers, null, 2)
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
