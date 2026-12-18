import { withReactionStatus } from '../../lib/cosmetics.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Shortens a long URL using TinyURL. No API key required.',
  usage: 'Usage: `{prefix}tinyurl <url>`\n\nExample: `{prefix}tinyurl https://example.com/very/long/path?query=value`',
  message: 'URL SHORTENER',
  error: 'TinyURL service unavailable.',
  invalid: 'Invalid response from TinyURL.',
  message2: '🔗 *URL SHORTENER*\n\nOriginal: {url}\nShort: *{short}*',
  label: '📋 Copy Short URL',
  failed: 'Failed to shorten URL: {error}',
};

const URL_RE = /^https?:\/\/.{3,}/i;

export default {
  name: 'tinyurl',
  aliases: ['shorten', 'short', 'shorturl'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 4000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const url = args[0]?.trim();
    if (!url || !URL_RE.test(url)) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.message
      );
    }

    await withReactionStatus(m, async () => {
      try {
        const res = await fetch(
          `https://tinyurl.com/api-create.php?url=${encodeURIComponent(url)}`,
          { signal: AbortSignal.timeout(8000) }
        );
        if (!res.ok) throw new Error(TEXT.error);
        const short = (await res.text()).trim();
        if (!short.startsWith('http')) throw new Error(TEXT.invalid);

        const text = fill(TEXT.message2, { url: url.length > 55 ? url.slice(0, 52) + '...' : url, short });
        try {
          await copyResultCard(sock, m.from, {
            text:       text,
            copyLabel:  TEXT.label,
            copyValue:  short,
          }, { quoted: m });
        } catch (_) {
          await m.reply(text);
        }
      } catch (err) {
        await m.reply.error(fill(TEXT.failed, { error: err.message }));
      }
    });
  }
};
