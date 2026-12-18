import path from 'path';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Download a file from a URL (max 200 MB). Usage: .fetch <url>',
  usage: 'Usage: `{prefix}fetch <url>` — give me a link to download.',
  failed: 'Failed to fetch URL: {error}',
  error: 'HTTP Error {status}',
  tooBig: 'File too large ({max} MB max).',
  error2: 'Broken JSON.',
};

const MAX_BYTES = 200 * 1024 * 1024;
const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';

export default {
  name: 'fetch',
  aliases: [],
  category: 'utility',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args , prefix }) => {
    const p = prefix || '.';
    let text = args.join(' ').trim() || m.quoted?.text || '';
    if (!/^https?:\/\//i.test(text)) text = text.match(/https?:\/\/\S+/i)?.[0] || '';
    if (!text) return await m.reply.error(fill(TEXT.usage, { prefix: p }));

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);

    let res;
    try {
      res = await fetch(text, { redirect: 'follow', headers: { 'user-agent': UA }, signal: controller.signal });
    } catch (e) {
      clearTimeout(timeout);
      return await m.reply.error(fill(TEXT.failed, { error: e.message }));
    }
    clearTimeout(timeout);

    if (!res.ok) return await m.reply.error(fill(TEXT.error, { status: res.status }));

    const type = (res.headers.get('content-type') || '').split(';')[0];
    const size = Number(res.headers.get('content-length') || 0);
    if (size > MAX_BYTES) return await m.reply.error(fill(TEXT.tooBig, { max: MAX_BYTES / 1024 / 1024 }));

    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > MAX_BYTES) return await m.reply.error(fill(TEXT.tooBig, { max: MAX_BYTES / 1024 / 1024 }));

    const finalUrl = res.url || text;
    let filename = 'file';
    try { filename = path.basename(new URL(finalUrl).pathname) || 'file'; } catch (_) {}
    if (!filename || filename === '/' || filename === '.') filename = 'file';

    if (type.startsWith('image/')) {
      return await sock.sendMessage(m.from, { image: buffer, caption: text }, { quoted: m });
    }

    if (type === 'application/json') {
      try {
        const pretty = JSON.stringify(JSON.parse(buffer.toString()), null, 2);
        await m.reply(pretty.slice(0, 65536));
        return await sock.sendMessage(m.from, {
          document: Buffer.from(pretty),
          fileName: 'file.json',
          mimetype: 'application/json',
        }, { quoted: m });
      } catch (_) {
        return await m.reply.error(TEXT.error2);
      }
    }

    if (type.startsWith('text/')) {
      const txt = buffer.toString('utf8');
      await m.reply(txt.slice(0, 65536));
      return await sock.sendMessage(m.from, {
        document: Buffer.from(txt),
        fileName: type === 'text/html' ? 'file.html' : 'file.txt',
        mimetype: type || 'text/plain',
      }, { quoted: m });
    }

    return await sock.sendMessage(m.from, {
      document: buffer,
      fileName: filename,
      mimetype: type || 'application/octet-stream',
      caption: text,
    }, { quoted: m });
  },
};
