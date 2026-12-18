import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: '📋 Share long text/code via pastebin. Usage: .pastebin <text> / .getpaste <url>',
  error: 'pastebin returned HTTP {status}.',
  invalid: 'Invalid paste id.',
  notFound: 'paste not found (HTTP {status}).',
  message: 'Give me a paste link or id: `{prefix}getpaste https://pastebin.com/xxxxxx`',
  message2: '📋 *PASTE {id}*\n\n````\n{value}\n````',
  failed: 'Could not read that paste: {error}',
  replyHint: 'Share long text or code as a link instead of flooding the chat.\n\n`{prefix}pastebin <text>` — public paste, expires in 10 minutes\n`{prefix}pastebin private <text>` — unlisted paste, lives 1 week\n`{prefix}getpaste <url>` — read a paste back\n\nYou can also reply to a message with `{prefix}pastebin`.',
  message3: 'PASTEBIN',
  tooBig: 'Paste too large — pastebin allows up to ~{max}KB.',
  message4: '📋 *PASTE CREATED*\n\n{url}\n\n{value} · expires {value2}\n_Read it back:_ `{prefix}getpaste {url2}`',
  failed2: 'Could not create the paste: {error}',
  unlisted: '🔒 Unlisted',
  public: '🌍 Public',
  inWeek: 'in 1 week',
  inMinutes: 'in 10 minutes',
};

const API_KEY = 'h9WMT2Mn9QW-qDhvUSc-KObqAYcjI0he';

async function createPaste(text, { unlisted = false } = {}) {
  const body = new URLSearchParams({
    api_dev_key: API_KEY,
    api_option: 'paste',
    api_paste_code: text,
    api_paste_name: `NEXORA paste - ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
    api_paste_expire_date: unlisted ? '1W' : '10M',
    api_paste_private: unlisted ? '1' : '0',
  });
  const res = await fetch('https://pastebin.com/api/api_post.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(fill(TEXT.error, { status: res.status }));
  const url = await res.text();
  if (!url.startsWith('https://pastebin.com/')) throw new Error(url.slice(0, 200));
  return url;
}

async function readPaste(link) {
  const id = link.replace(/.*pastebin\.com\//, '').replace(/^raw\//, '').trim();
  if (!/^[A-Za-z0-9]+$/.test(id)) throw new Error(TEXT.invalid);
  const res = await fetch(`https://pastebin.com/raw/${id}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(fill(TEXT.notFound, { status: res.status }));
  return { id, content: await res.text() };
}

export default {
  name: 'pastebin',
  aliases: ['getpaste'], // 'paste' reserved for the paste.rs uploader
  category: 'utility',
  description: TEXT.description,
  cooldown: 8000,

  execute: async ({ m, sock, args, prefix, commandName }) => {
    const p = prefix || '.';
    await withReactionStatus(m, async () => {
      const mode = args[0]?.toLowerCase();

      if (mode && (commandName === 'getpaste' || mode.startsWith('http') || /^[A-Za-z0-9]{6,12}$/.test(mode) && args.length === 1)) {
        const link = args[0];
        if (!link) return await m.reply.warn(fill(TEXT.message, { prefix: p }));
        try {
          const { id, content } = await readPaste(link);
          const preview = content.length > 3800 ? content.slice(0, 3800) + '\n...' : content;
          return await m.reply(
            fill(TEXT.message2, { id, value: preview.replace(/`{3,}/g, "'''") })
          );
        } catch (err) {
          return await m.reply.error(fill(TEXT.failed, { error: err.message }));
        }
      }

      let text = args.join(' ');
      let unlisted = false;
      if (args[0]?.toLowerCase() === 'private') {
        unlisted = true;
        text = args.slice(1).join(' ');
      }
      if (!text && m.quoted?.text) text = m.quoted.text;
      if (!text) {
        return await m.reply.info(
          fill(TEXT.replyHint, { prefix: p }),
          TEXT.message3
        );
      }
      if (text.length > 300_000) {
        return await m.reply.warn(fill(TEXT.tooBig, { max: 300 }));
      }

      try {
        const url = await createPaste(text, { unlisted });
        return await m.reply(
          fill(TEXT.message4, { url, value: unlisted ? TEXT.unlisted : TEXT.public, value2: unlisted ? TEXT.inWeek : TEXT.inMinutes, prefix: p, url2: url.replace(/.*pastebin\.com\//, '') })
        );
      } catch (err) {
        return await m.reply.error(fill(TEXT.failed2, { error: err.message }));
      }
    });
  },
};
