import { withReactionStatus } from '../../lib/cosmetics.js';
import { zipSync } from 'fflate';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Pull Base44-hosted files into a .zip archive.',
  usage: 'Usage: `{prefix}b44 <base44-file-url> [more urls...]`\n\nPulls Base44-hosted files (media.base44.com / base44.app file links) into one `.zip` archive.\nUp to {max} files, {fmtBytes} each. You can also reply to a message containing the links.',
  base44PullTitle: 'BASE44 PULL',
  notABase44File: 'Not a Base44 file link: {links}{more}\n\nThis command only accepts media.base44.com and base44.app/api/apps/<app>/files/ links.',
  http: 'HTTP {status}',
  emptyFile: 'empty file',
  tooBig: 'too big ({count})',
  archiveCapReached: 'archive cap reached',
  fileZippedTo: '📦 `{zipName}` — {count} file{plural}, {size} (zipped to {zipSize}){note}',
  couldNotPullAny: 'Could not pull any file.\n{reasons}',
};

const MAX_FILES = 15;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_BYTES = 80 * 1024 * 1024;
const UA = 'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120 Mobile';

const isBase44Url = (u) => {
  try {
    const parsed = new URL(u);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname === 'media.base44.com') return true;
    if (parsed.hostname === 'base44.app' && /\/api\/apps\/[^/]+\/files\//.test(parsed.pathname)) return true;
    return false;
  } catch {
    return false;
  }
};

const fileNameFromUrl = (u) => {
  try {
    const tail = new URL(u).pathname.split('/').filter(Boolean).pop() || 'file';
    return decodeURIComponent(tail).slice(0, 90);
  } catch {
    return 'file';
  }
};

const fmtBytes = (n) => {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
};

export default {
  name: 'b44',
  aliases: ['base44', 'b44zip'],
  category: 'download',
  description: TEXT.description,
  cooldown: 10000,

  execute: async ({ m, sock, text, args, prefix }) => {
    const p = prefix || '.';
    // accept urls from args, or from the quoted/replied message text (a list
    // of links pasted on several lines)
    let urls = args.map((a) => a.trim()).filter(Boolean);
    if (!urls.length && m.quoted?.text) {
      urls = (m.quoted.text.match(/https?:\/\/[^\s]+/g) || []);
    }

    const usage = async () => await m.reply.info(
      fill(TEXT.usage, { prefix: p, max: MAX_FILES, fmtBytes: fmtBytes(MAX_FILE_BYTES) }),
      TEXT.base44PullTitle
    );

    if (!urls.length) return usage();

    const bad = urls.filter((u) => !isBase44Url(u));
    if (bad.length) {
      return await m.reply.error(
        fill(TEXT.notABase44File, { links: bad.slice(0, 3).map((u) => `\`${u.slice(0, 60)}\``).join(', '), more: (bad.length > 3 ? ` (+${bad.length - 3} more)` : '') }),
        TEXT.base44PullTitle
      );
    }
    if (urls.length > MAX_FILES) urls = urls.slice(0, MAX_FILES);

    await withReactionStatus(m, async () => {
      const files = new Map();
      const failed = [];
      let total = 0;
      const usedNames = new Set();

      for (const url of urls) {
        let name = fileNameFromUrl(url);
        while (usedNames.has(name)) name = name.replace(/(\.[^.]*)?$/, `_$1`); // dedupe
        usedNames.add(name);
        try {
          const res = await fetch(url, {
            redirect: 'follow',
            signal: AbortSignal.timeout(45000),
            headers: { 'User-Agent': UA },
          });
          if (!res.ok) throw new Error(fill(TEXT.http, { status: res.status }));
          const buf = Buffer.from(await res.arrayBuffer());
          if (!buf.length) throw new Error(TEXT.emptyFile);
          if (buf.length > MAX_FILE_BYTES) throw new Error(fill(TEXT.tooBig, { count: fmtBytes(buf.length) }));
          total += buf.length;
          if (total > MAX_TOTAL_BYTES) throw new Error(TEXT.archiveCapReached);
          files.set(name, new Uint8Array(buf));
        } catch (e) {
          failed.push(`${name} — ${e.message}`);
        }
      }

      if (!files.size) {
        throw new Error(fill(TEXT.couldNotPullAny, { reasons: failed.join('\n') }).slice(0, 600));
      }

      // zipSync takes a plain { name: bytes } object, not a Map
      const zip = Buffer.from(zipSync(Object.fromEntries(files), { level: 6 }));
      const stamp = new Date().toISOString().slice(5, 16).replace(/[-:T]/g, '');
      const zipName = `base44-${files.size}file${files.size !== 1 ? 's' : ''}-${stamp}.zip`;

      await sock.sendMessage(m.from, {
        document: zip,
        fileName: zipName,
        mimetype: 'application/zip',
      }, { quoted: m });

      const note = failed.length
        ? `\n⚠️ ${failed.length} file(s) skipped:\n` + failed.slice(0, 4).map((f) => `• ${f}`).join('\n')
        : '';
      await m.reply(fill(TEXT.fileZippedTo, { zipName: zipName, count: files.size, plural: files.size !== 1 ? 's' : '', size: fmtBytes(total), zipSize: fmtBytes(zip.length), note: note }));
    });
  },
};
