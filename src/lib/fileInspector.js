/**
 * fileInspector.js — read a document or archive without trusting it.
 *
 * The bot receives files it did not ask for, so nothing here executes, extracts
 * to disk or inflates without a ceiling. Archives are read from their own
 * central directory (no decompression at all), and text is pulled out of
 * documents by inflating one named entry at a time under a byte cap.
 *
 * Output is a report object; rendering lives in the .inspect command.
 */
import { inflateSync, gunzipSync } from 'fflate';
import { inspectByFormat, familyOf, extFromMime } from './fileFormats.js';

export const LIMITS = {
  download: 64 * 1024 * 1024, // refuse to hold more than this in memory
  entry: 24 * 1024 * 1024, // one inflated entry
  total: 96 * 1024 * 1024, // all inflation together
  entries: 500, // listing rows we will render
  text: 6000, // characters of extracted text we keep
};

const EXEC = /\.(exe|scr|com|bat|cmd|msi|pif|dll|hta|lnk)$/i;
// Scripts are runnable too, but a source tree full of .js is not a warning —
// they get their own flag and a softer line in the summary.
const SCRIPT = /\.(js|jse|vbs|vbe|wsf|wsh|ps1|jar|apk|sh|py)$/i;
const MACRO = /\.(docm|xlsm|pptm|xlam|dotm)$/i;
const DOUBLE = /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|txt|csv|mp4|mp3)\.(exe|scr|bat|cmd|js|vbs|com|msi|pif|hta)$/i;
const NESTED = /\.(zip|rar|7z|tar|gz|tgz|bz2|xz|jar|apk|docx|xlsx|pptx)$/i;

/**
 * Does this entry resolve outside the archive root? Absolute paths, Windows
 * drive letters and any '..' segment all do. Nothing here is unpacked, so this
 * is not a live hazard for the bot — but a listing that stays quiet about
 * zip-slip is useless to whoever extracts the archive next, and it is the
 * cheapest warning in the whole report.
 */
const escapesRoot = (name) => {
  const n = String(name || '').replace(/\\/g, '/');
  if (!n) return false;
  if (n.startsWith('/')) return true;
  if (/^[a-z]:\//i.test(n)) return true;
  return n.split('/').includes('..');
};

const bytes = (n) => {
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
};

/** Magic-byte sniffing. Extensions lie; the first bytes usually do not. */
export function sniff(buf, _name = '') {
  const b = buf;
  const at = (off, str) => b.length >= off + str.length && b.toString('latin1', off, off + str.length) === str;
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5 || b[2] === 7)) return 'zip';
  if (b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b) return 'gzip';
  if (at(257, 'ustar')) return 'tar';
  if (at(0, 'Rar!')) return 'rar';
  if (b.length >= 6 && b[0] === 0x37 && b[1] === 0x7a && b[2] === 0xbc && b[3] === 0xaf) return '7z';
  if (at(0, '%PDF')) return 'pdf';
  if (b.length >= 12 && at(4, 'ftyp')) return 'video';
  if (b.length >= 12 && at(0, 'RIFF') && at(8, 'WAVE')) return 'audio';
  if (b.length >= 3 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return 'audio';
  if (b.length >= 8 && b[0] === 0x89 && at(1, 'PNG')) return 'image';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image';
  if (at(0, 'GIF8')) return 'image';
  // A name is a hint, never evidence: a .txt can hold an executable and a
  // .bin can hold plain text, so the bytes decide and the extension is only
  // used later, to pick a reader.
  if (b.length >= 2 && ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff))) return 'text'; // UTF-16
  const probe = b.subarray(0, 4096);
  if (!probe.includes(0)) return 'text';
  return 'binary';
}

// ── ZIP: read the central directory, never the data ─────────────────────────

const u16 = (b, o) => b.readUInt16LE(o);
const u32 = (b, o) => b.readUInt32LE(o);
const u64 = (b, o) => Number(b.readBigUInt64LE(o));

/** Entries from the central directory: name, sizes, method, unix mode. */
export function listZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (u32(buf, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('no zip central directory found');

  let count = u16(buf, eocd + 10);
  let cdOffset = u32(buf, eocd + 16);
  let cdSize = u32(buf, eocd + 12);

  // Zip64: the 32-bit fields are saturated and the real values live in the
  // zip64 EOCD record, pointed at by a locator just before the EOCD.
  if (cdOffset === 0xffffffff || count === 0xffff) {
    const loc = eocd - 20;
    if (loc >= 0 && u32(buf, loc) === 0x07064b50) {
      const z64 = u64(buf, loc + 8);
      if (u32(buf, z64) === 0x06064b50) {
        count = u64(buf, z64 + 32);
        cdSize = u64(buf, z64 + 40);
        cdOffset = u64(buf, z64 + 48);
      }
    }
  }

  const entries = [];
  let p = cdOffset;
  const end = Math.min(buf.length, cdOffset + cdSize);
  for (let i = 0; i < count && p + 46 <= end; i++) {
    if (u32(buf, p) !== 0x02014b50) break;
    const madeBy = u16(buf, p + 4);
    const method = u16(buf, p + 10);
    let compSize = u32(buf, p + 20);
    let size = u32(buf, p + 24);
    const nameLen = u16(buf, p + 28);
    const extraLen = u16(buf, p + 30);
    const commentLen = u16(buf, p + 32);
    const extAttr = u32(buf, p + 38);
    const localOffset = u32(buf, p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);

    // Zip64 extended information in the extra field.
    let x = p + 46 + nameLen;
    const xEnd = x + extraLen;
    while (x + 4 <= xEnd) {
      const id = u16(buf, x);
      const len = u16(buf, x + 2);
      if (id === 0x0001) {
        let q = x + 4;
        if (size === 0xffffffff && q + 8 <= x + 4 + len) { size = u64(buf, q); q += 8; }
        if (compSize === 0xffffffff && q + 8 <= x + 4 + len) { compSize = u64(buf, q); }
      }
      x += 4 + len;
    }

    const mode = (extAttr >>> 16) & 0xffff;
    const dir = name.endsWith('/');
    entries.push({
      name,
      size,
      compSize,
      method,
      dir,
      localOffset,
      exec: !dir && madeBy >>> 8 === 3 && (mode & 0o111) !== 0,
      link: !dir && madeBy >>> 8 === 3 && (mode & 0o170000) === 0o120000,
      nested: !dir && NESTED.test(name),
      escape: !dir && escapesRoot(name),
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Inflate one zip entry by name, under the byte cap. */
export function readZipEntry(buf, entries, name, cap = LIMITS.entry) {
  const hit = entries.find((e) => e.name === name && !e.dir);
  if (!hit) return null;
  if (hit.size > cap) throw new Error(`${name} is ${bytes(hit.size)}, over the ${bytes(cap)} read cap`);
  const local = hit.localOffset;
  if (u32(buf, local) !== 0x04034b50) throw new Error('bad local header');
  const nameLen = u16(buf, local + 26);
  const extraLen = u16(buf, local + 28);
  const start = local + 30 + nameLen + extraLen;
  const raw = buf.subarray(start, start + hit.compSize);
  if (hit.method === 0) return raw;
  if (hit.method !== 8) throw new Error(`compression method ${hit.method} not supported`);
  return Buffer.from(inflateSync(raw, { out: new Uint8Array(hit.size) }));
}

// ── TAR ─────────────────────────────────────────────────────────────────────

export function listTar(buf) {
  const entries = [];
  let p = 0;
  let longName = '';
  while (p + 512 <= buf.length) {
    const block = buf.subarray(p, p + 512);
    if (block.every((b) => b === 0)) break;
    const rawName = block.toString('utf8', 0, 100).replace(/\0.*$/, '');
    const prefix = block.toString('utf8', 345, 500).replace(/\0.*$/, '');
    const sizeField = block.toString('ascii', 124, 136).replace(/\0| /g, '');
    const size = parseInt(sizeField, 8) || 0;
    const type = String.fromCharCode(block[156] || 48);
    const name = longName || (prefix ? `${prefix}/${rawName}` : rawName);
    if (type === 'L') { longName = buf.toString('utf8', p + 512, p + 512 + size).replace(/\0.*$/, ''); p += 512 + Math.ceil(size / 512) * 512; continue; }
    longName = '';
    if (name) {
      entries.push({
        name,
        size,
        compSize: size,
        dir: type === '5' || name.endsWith('/'),
        exec: type !== '5' && (block[100] & 0o111) !== 0,
        link: type === '2',
        nested: type !== '5' && NESTED.test(name),
        escape: type !== '5' && escapesRoot(name),
      });
    }
    p += 512 + Math.ceil(size / 512) * 512;
  }
  return entries;
}

// ── Documents ───────────────────────────────────────────────────────────────

const decodeXml = (s) =>
  String(s)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d))
    .replace(/&amp;/g, '&');

const clip = (s, cap = LIMITS.text) => (s.length > cap ? `${s.slice(0, cap)}…` : s);

/** Word/Excel/PowerPoint: the text is XML inside the zip. */
function inspectOoxml(buf, _ext) {
  const entries = listZip(buf);
  const has = (n) => entries.some((e) => e.name === n);
  const read = (n) => {
    try { const b = readZipEntry(buf, entries, n); return b ? b.toString('utf8') : ''; } catch { return ''; }
  };

  const core = read('docProps/core.xml');
  const meta = {
    title: decodeXml((/<dc:title>([\s\S]*?)<\/dc:title>/.exec(core) || [])[1] || ''),
    author: decodeXml((/<dc:creator>([\s\S]*?)<\/dc:creator>/.exec(core) || [])[1] || ''),
    modifiedBy: decodeXml((/<cp:lastModifiedBy>([\s\S]*?)<\/cp:lastModifiedBy>/.exec(core) || [])[1] || ''),
    created: ((/<dcterms:created[^>]*>([\s\S]*?)<\/dcterms:created>/.exec(core) || [])[1] || '').slice(0, 10),
  };

  let kind = 'ooxml';
  let text = '';
  const parts = {};

  if (has('word/document.xml')) {
    kind = 'docx';
    const xml = read('word/document.xml');
    text = decodeXml((xml.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || []).map((m) => m.replace(/<[^>]+>/g, '')).join(' '));
    parts.paragraphs = (xml.match(/<w:p[ >]/g) || []).length;
    parts.words = text.split(/\s+/).filter(Boolean).length;
  } else if (has('xl/workbook.xml')) {
    kind = 'xlsx';
    const wb = read('xl/workbook.xml');
    parts.sheets = (wb.match(/<sheet[ >]/g) || []).length;
    const sheetNames = [...wb.matchAll(/<sheet[^>]*name="([^"]+)"/g)].map((m) => m[1]);
    parts.sheetNames = sheetNames.slice(0, 12);
    const shared = read('xl/sharedStrings.xml');
    text = decodeXml((shared.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map((m) => m.replace(/<[^>]+>/g, '')).join(' '));
  } else if (has('ppt/presentation.xml')) {
    kind = 'pptx';
    const slides = entries.filter((e) => /^ppt\/slides\/slide\d+\.xml$/.test(e.name));
    parts.slides = slides.length;
    const first = slides.slice(0, 3).map((s) => {
      const xml = read(s.name);
      return decodeXml((xml.match(/<a:t>([\s\S]*?)<\/a:t>/g) || []).map((m) => m.replace(/<[^>]+>/g, '')).join(' '));
    }).filter(Boolean);
    text = first.join(' ');
  }

  return { kind, entries, meta, parts, text: clip(text).trim() };
}

/** PDF: header, page count, Info dictionary, best-effort text. */
function inspectPdf(buf) {
  const raw = buf.toString('latin1');
  const version = (/%PDF-(\d+\.\d+)/.exec(raw) || [])[1] || '';
  const encrypted = /\/Encrypt\s/.test(raw);
  const pageMatches = raw.match(/\/Type\s*\/Page[^s]/g) || [];
  const counts = [...raw.matchAll(/\/Count\s+(\d+)/g)].map((m) => +m[1]);
  const pages = Math.max(pageMatches.length, ...(counts.length ? counts : [0]));

  const info = (key) => {
    const m = new RegExp(`/${key}\\s*\\(([^)]*)\\)`).exec(raw);
    return m ? decodeXml(m[1].replace(/\\([()\\])/g, '$1')) : '';
  };

  // Text: inflate FlateDecode streams and pull the strings out of Tj/TJ.
  let text = '';
  let inflated = 0;
  const streamRe = /stream\r?\n/g;
  let m;
  while ((m = streamRe.exec(raw)) && text.length < LIMITS.text && inflated < 12) {
    const start = m.index + m[0].length;
    const end = raw.indexOf('endstream', start);
    if (end < 0) break;
    const chunk = buf.subarray(start, end);
    let data = null;
    try {
      data = Buffer.from(inflateSync(chunk, { out: new Uint8Array(LIMITS.entry) }));
      inflated++;
    } catch { continue; }
    const content = data.toString('latin1');
    const strings = [...content.matchAll(/\((?:\\.|[^()\\])*\)/g)].map((s) => s[0].slice(1, -1).replace(/\\([()\\])/g, '$1'));
    if (strings.length) text += strings.join(' ');
    streamRe.lastIndex = end;
  }

  return {
    kind: 'pdf',
    version,
    encrypted,
    pages: pages || 0,
    meta: {
      title: info('Title'),
      author: info('Author'),
      producer: info('Producer'),
      created: info('CreationDate'),
    },
    parts: {
      images: (raw.match(/\/Subtype\s*\/Image/g) || []).length,
      fonts: new Set((raw.match(/\/BaseFont\s*\/([^\s/]+)/g) || []).map((s) => s.split('/').pop())).size,
      attachments: (raw.match(/\/EmbeddedFile/g) || []).length,
    },
    text: clip(text.replace(/\s+/g, ' ').trim()),
  };
}

// ── Report ──────────────────────────────────────────────────────────────────

const extOf = (name) => (/\.([a-z0-9]{1,8})$/i.exec(name || '') || [null, ''])[1].toLowerCase();

function archiveReport(kind, entries) {
  const files = entries.filter((e) => !e.dir);
  const totalRaw = files.reduce((s, e) => s + (e.size || 0), 0);
  const totalPacked = files.reduce((s, e) => s + (e.compSize || 0), 0);
  const ratio = totalPacked > 0 ? totalRaw / totalPacked : 0;
  const warnings = [];

  const exec = files.filter((e) => EXEC.test(e.name) || (e.exec && !SCRIPT.test(e.name)));
  if (exec.length) warnings.push(`${exec.length} executable${exec.length === 1 ? '' : 's'} inside (${exec.slice(0, 3).map((e) => e.name.split('/').pop()).join(', ')})`);
  const scripts = files.filter((e) => SCRIPT.test(e.name));
  if (scripts.length && !exec.length) warnings.push(`${scripts.length} script${scripts.length === 1 ? '' : 's'} inside — read before running`);
  const macro = files.filter((e) => MACRO.test(e.name));
  if (macro.length) warnings.push(`${macro.length} macro-enabled Office file${macro.length === 1 ? '' : 's'}`);
  const doubled = files.filter((e) => DOUBLE.test(e.name));
  if (doubled.length) warnings.push(`double extension: ${doubled[0].name}`);
  const links = files.filter((e) => e.link);
  if (links.length) warnings.push(`${links.length} symlink${links.length === 1 ? '' : 's'}`);
  // Every nested container counts. This used to drop entries whose extension
  // matched the outer file's, which meant a zip holding a zip — the commonest
  // nested case there is — reported nothing at all.
  const nested = files.filter((e) => e.nested);
  if (nested.length) warnings.push(`${nested.length} nested container${nested.length === 1 ? '' : 's'} (${nested[0].name.split('/').pop()})`);
  const escapes = files.filter((e) => e.escape);
  if (escapes.length) warnings.push(`${escapes.length} entr${escapes.length === 1 ? 'y' : 'ies'} escape${escapes.length === 1 ? 's' : ''} the archive root (${escapes[0].name})`);
  if (ratio > 200 && totalRaw > 50 * 1024 * 1024) warnings.push(`expansion ratio ${Math.round(ratio)}:1 — possible zip bomb`);
  if (files.length > LIMITS.entries) warnings.push(`listing first ${LIMITS.entries} of ${files.length} files`);

  const byExt = {};
  for (const f of files) {
    const e = extOf(f.name) || 'none';
    byExt[e] = (byExt[e] || 0) + 1;
  }
  const topExt = Object.entries(byExt).sort((a, b) => b[1] - a[1]).slice(0, 6);

  return {
    kind,
    entries: files.slice(0, LIMITS.entries).map((e) => ({
      name: e.name,
      size: e.size,
      dir: e.dir,
      flag: EXEC.test(e.name) || (e.exec && !SCRIPT.test(e.name)) ? 'exec' : SCRIPT.test(e.name) ? 'script' : MACRO.test(e.name) ? 'macro' : e.link ? 'link' : e.escape ? 'escape' : e.nested ? 'nested' : '',
    })),
    stats: {
      files: files.length,
      folders: entries.length - files.length,
      totalRaw,
      totalPacked,
      ratio,
      topExt,
    },
    warnings,
  };
}

/**
 * Inspect one buffer. Never throws for a file it cannot read — the report says
 * so, because the person holding the file still wants to know what it is.
 */
export async function inspectBuffer(buf, { name = '', mimetype = '', declaredPages = 0 } = {}) {
  // A photo forwarded from a phone arrives with a mime type and no name.
  const ext = extOf(name) || extFromMime(mimetype);
  const kind = sniff(buf, name);
  const base = {
    name: name || '(unnamed)',
    ext,
    size: buf.length,
    mime: mimetype || '',
    detected: kind,
    family: familyOf(ext, kind),
    warnings: [],
    entries: [],
    stats: null,
    text: '',
    meta: {},
    parts: {},
  };

  try {
    if (kind === 'zip') {
      const entries = listZip(buf);
      // EPUB is a zip with an OPF package document — read the title, not the parts.
      if (entries.some((e) => e.name === 'META-INF/container.xml') || ext === 'epub') {
        const listing = entries.slice(0, LIMITS.entries).map((e) => ({ name: e.name, size: e.size, dir: e.dir, flag: '' }));
        const rows = [['Format', 'EPUB (zip container)'], ['Files', String(entries.filter((e) => !e.dir).length)]];
        const meta = {};
        try {
          const opf = entries.find((e) => /\.opf$/i.test(e.name));
          if (opf) {
            const xml = readZipEntry(buf, entries, opf.name, 512 * 1024)?.toString('utf8') || '';
            const pick = (tag) => (new RegExp(`<dc:${tag}[^>]*>([^<]+)</dc:${tag}>`, 'i').exec(xml)?.[1] || '').trim();
            if (pick('title')) { rows.push(['Title', pick('title').slice(0, 70)]); meta.title = pick('title'); }
            if (pick('creator')) { rows.push(['Author', pick('creator').slice(0, 60)]); meta.author = pick('creator'); }
            if (pick('language')) rows.push(['Language', pick('language')]);
            const chapters = entries.filter((e) => /(\.x?html?|\.xml)$/i.test(e.name)).length;
            if (chapters) rows.push(['Chapters', String(chapters)]);
          }
        } catch { /* metadata is a bonus, not the report */ }
        return { ...base, detected: 'epub', family: 'Ebook', rows, meta, entries: listing };
      }
      if (ext === 'docx' || ext === 'xlsx' || ext === 'pptx' || entries.some((e) => e.name === '[Content_Types].xml')) {
        const doc = inspectOoxml(buf, ext);
        return { ...base, ...doc, detected: doc.kind, text: doc.text, entries: entries.slice(0, LIMITS.entries).map((e) => ({ name: e.name, size: e.size, dir: e.dir, flag: '' })) };
      }
      return { ...base, ...archiveReport('zip', entries) };
    }
    if (kind === 'tar') return { ...base, ...archiveReport('tar', listTar(buf)) };
    if (kind === 'gzip') {
      const inner = Buffer.from(gunzipSync(buf, { out: new Uint8Array(Math.min(LIMITS.total, 128 * 1024 * 1024)) }));
      if (sniff(inner) === 'tar') {
        const report = archiveReport('tar.gz', listTar(inner));
        return { ...base, ...report, detected: 'tar.gz', stats: { ...report.stats, unpacked: inner.length } };
      }
      return {
        ...base,
        detected: 'gzip',
        stats: { files: 1, unpacked: inner.length },
        text: sniff(inner) === 'text' ? clip(inner.toString('utf8')) : '',
        entries: [{ name: name.replace(/\.gz$/i, '') || 'payload', size: inner.length, flag: '' }],
      };
    }
    if (kind === 'rar' || kind === '7z') {
      return {
        ...base,
        warnings: [`${kind.toUpperCase()} is a packed format we cannot list without a decoder — size and type only`],
        stats: { files: 0 },
      };
    }
    if (kind === 'pdf') {
      const pdf = inspectPdf(buf);
      return { ...base, ...pdf, detected: 'pdf', warnings: pdf.encrypted ? ['encrypted PDF — text may be unreadable'] : [], pages: pdf.pages || declaredPages };
    }
    const declaredFamily = familyOf(ext, kind);
    const extensionKnowsBetter = declaredFamily && declaredFamily !== 'Text' && kind === 'text';
    if (kind === 'text' && !extensionKnowsBetter) {
      const text = buf.toString('utf8');
      const lines = text.split(/\r?\n/);
      const parts = { lines: lines.length, chars: text.length };
      if (ext === 'json') {
        try { const j = JSON.parse(text); parts.shape = Array.isArray(j) ? `array of ${j.length}` : `object with ${Object.keys(j).length} keys`; } catch { base.warnings.push('declared .json but does not parse'); }
      }
      if (ext === 'csv' || ext === 'tsv') {
        const sep = ext === 'tsv' ? '\t' : ',';
        parts.rows = lines.filter(Boolean).length;
        parts.columns = (lines[0] || '').split(sep).length;
      }
      return { ...base, detected: 'text', parts, text: clip(text) };
    }
    // Everything else: the long tail lives in fileFormats.js.
    const formatted = await inspectByFormat(buf, { ext, kind });
    return {
      ...base,
      ...formatted,
      family: formatted.family || base.family,
      warnings: [...base.warnings, ...(formatted.warnings || [])],
      entries: formatted.entries || [],
    };
  } catch (err) {
    return { ...base, warnings: [...base.warnings, `could not read it: ${err.message}`] };
  }
}

export { bytes, extOf };

export default { inspectBuffer, sniff, listZip, listTar, readZipEntry, LIMITS, bytes, extOf };
