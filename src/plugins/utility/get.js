
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Fetch a website and return its raw HTML. Usage: .get <url> [offset]',
  message: 'Internal/private network addresses are blocked.',
  message2: 'GET HTML',
  usage: 'Usage: `{prefix}get <url> [offset]`\n\nExample: `{prefix}get example.com` — first {chunk} chars\n`{prefix}get example.com {chunk}` — next chunk',
  error: 'Site returned HTTP {status} {value}',
  error2: 'The site returned an empty body.',
  message4: 'Offset {offset} is past the end of the document (total {total} chars).',
  message5: '🌐 *{url}*\n{ctype} • {total} chars • showing {offset}-{value}{title}',
  note: '\n\n_More: `{prefix}get {url} {value}`_',
  documentFullyShown: '\n\n_Document fully shown._',
};

const CHUNK = 3500;               // chars per reply — keeps WhatsApp messages fast
const MAX_BYTES = 2 * 1024 * 1024; // don't pull more than 2MB into memory

const PRIVATE_HOST_RE =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|::1|\[::1\]|172\.(1[6-9]|2\d|3[01])\.)/i;

const normalizeUrl = (raw) => {
  if (!raw) return null;
  let url = raw.trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (PRIVATE_HOST_RE.test(u.hostname)) return null;
    return u.toString();
  } catch (_) {
    return null;
  }
};

export default {
  name: 'get',
  aliases: ['fetchhtml', 'html'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 6000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const url = normalizeUrl(args[0]);
    if (!url) {
      if (args[0] && PRIVATE_HOST_RE.test(args[0])) {
        return await m.reply.info(TEXT.message, TEXT.message2);
      }
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p, chunk: CHUNK }),
        TEXT.message2
      );
    }

    const offset = Math.max(0, parseInt(args[1], 10) || 0);

    await withReactionStatus(m, async () => {
      const res = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(15000),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      });

      if (!res.ok) throw new Error(fill(TEXT.error, { status: res.status, value: res.statusText || '' }).trim());

      const ctype = (res.headers.get('content-type') || '').split(';')[0].trim() || 'unknown';
      const body = (await res.text()).slice(0, MAX_BYTES);
      if (!body) throw new Error(TEXT.error2);

      const total = body.length;
      const chunk = body.slice(offset, offset + CHUNK);
      if (!chunk) {
        return await m.reply.info(
          fill(TEXT.message4, { offset, total }),
          TEXT.message2
        );
      }

      const truncated = offset + chunk.length < total;
      const title = (chunk.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || '').trim();

      const header =
        fill(TEXT.message5, { url, ctype, total: total.toLocaleString(), offset, value: offset + chunk.length, title: (title ? `\n📄 ${title.slice(0, 80)}` : '') });

      await m.reply(
        `${header}\n\n\`\`\`\n${chunk}\n\`\`\`${
          truncated ? fill(TEXT.note, { prefix: p, url, value: offset + chunk.length }) : TEXT.documentFullyShown
        }`
      );
    });
  },
};
