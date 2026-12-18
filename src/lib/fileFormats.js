// The .inspect readers: format detection and parsing for forwarded files.
// Nothing executes, extracts to disk, or inflates without a ceiling;
// inspectByFormat() returns a partial report or null and never throws.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { inflateSync, gunzipSync } from 'fflate';

export const FAMILY_BY_EXT = {
  png: 'Image', jpg: 'Image', jpeg: 'Image', gif: 'Image', webp: 'Image', bmp: 'Image', tif: 'Image', tiff: 'Image',
  heic: 'Image', heif: 'Image', avif: 'Image', ico: 'Image', svg: 'Image', psd: 'Image', raw: 'Image', cr2: 'Image', nef: 'Image',
  mp3: 'Audio', m4a: 'Audio', aac: 'Audio', ogg: 'Audio', oga: 'Audio', opus: 'Audio', wav: 'Audio', flac: 'Audio',
  amr: 'Audio', mid: 'Audio', midi: 'Audio', wma: 'Audio', aiff: 'Audio', caf: 'Audio',
  mp4: 'Video', m4v: 'Video', mkv: 'Video', webm: 'Video', mov: 'Video', avi: 'Video', '3gp': 'Video', ts: 'Video',
  m2ts: 'Video', flv: 'Video', wmv: 'Video', mpg: 'Video', mpeg: 'Video', ogv: 'Video',
  exe: 'Executable', dll: 'Executable', sys: 'Executable', so: 'Executable', dylib: 'Executable', elf: 'Executable',
  msi: 'Installer', msix: 'Installer', appx: 'Installer', dmg: 'Installer',
  pkg: 'Installer', deb: 'Package', rpm: 'Package', apk: 'Package', ipa: 'Package', jar: 'Package', war: 'Package',
  aar: 'Package', crx: 'Package', xpi: 'Package', nupkg: 'Package', whl: 'Package', gem: 'Package',
  class: 'Bytecode', dex: 'Bytecode', wasm: 'Bytecode', pyc: 'Bytecode', luac: 'Bytecode',
  ttf: 'Font', otf: 'Font', woff: 'Font', woff2: 'Font', ttc: 'Font', eot: 'Font',
  sqlite: 'Database', sqlite3: 'Database', db: 'Database', db3: 'Database', mdb: 'Database', accdb: 'Database',
  iso: 'Disk image', img: 'Disk image', vhd: 'Disk image', vdi: 'Disk image', qcow2: 'Disk image',
  torrent: 'Torrent', epub: 'Ebook', mobi: 'Ebook', azw: 'Ebook', azw3: 'Ebook', fb2: 'Ebook', cbz: 'Ebook', cbr: 'Ebook',
  eml: 'Mail', msg: 'Mail', mbox: 'Mail', ics: 'Calendar', ifb: 'Calendar', vcf: 'Contacts',
  pem: 'Certificate', crt: 'Certificate', cer: 'Certificate', der: 'Certificate', pfx: 'Certificate', p12: 'Certificate',
  key: 'Certificate', pub: 'Certificate', csr: 'Certificate', jks: 'Certificate',
  rar: 'Archive', '7z': 'Archive', bz2: 'Archive', xz: 'Archive', zst: 'Archive', lz4: 'Archive', cab: 'Archive', arj: 'Archive',
  txt: 'Text', md: 'Text', markdown: 'Text', log: 'Text', csv: 'Text', json: 'Text', jsonl: 'Text',
  xml: 'Text', yml: 'Text', yaml: 'Text', toml: 'Text', ini: 'Text', cfg: 'Text', conf: 'Text', env: 'Text',
  html: 'Text', htm: 'Text', css: 'Text', scss: 'Text', js: 'Text', mjs: 'Text', cjs: 'Text', tsx: 'Text',
  py: 'Text', rb: 'Text', go: 'Text', rs: 'Text', java: 'Text', c: 'Text', h: 'Text', cpp: 'Text', cs: 'Text',
  php: 'Text', sh: 'Text', bash: 'Text', ps1: 'Text', bat: 'Text', sql: 'Text', srt: 'Text', vtt: 'Text', ass: 'Text', tsv: 'Text',
};

const EXT_BY_MIME = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/bmp': 'bmp',
  'image/tiff': 'tiff', 'image/heic': 'heic', 'image/heif': 'heif', 'image/avif': 'avif', 'image/svg+xml': 'svg',
  'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/opus': 'opus',
  'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/flac': 'flac', 'audio/amr': 'amr', 'audio/midi': 'midi',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/x-matroska': 'mkv', 'video/3gpp': '3gp',
  'application/pdf': 'pdf', 'application/zip': 'zip', 'application/x-zip-compressed': 'zip', 'application/gzip': 'gz',
  'application/x-tar': 'tar', 'application/x-7z-compressed': '7z', 'application/vnd.rar': 'rar',
  'application/json': 'json', 'text/csv': 'csv', 'text/plain': 'txt', 'text/html': 'html', 'text/calendar': 'ics',
  'text/vcard': 'vcf', 'message/rfc822': 'eml', 'application/x-bittorrent': 'torrent',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.android.package-archive': 'apk', 'application/epub+zip': 'epub', 'font/ttf': 'ttf',
  'font/otf': 'otf', 'application/wasm': 'wasm', 'application/x-sqlite3': 'sqlite',
};

export const extFromMime = (mime = '') => EXT_BY_MIME[String(mime).toLowerCase().split(';')[0].trim()] || '';

export const familyOf = (ext, kind = '') =>
  FAMILY_BY_EXT[ext] || (kind === 'image' ? 'Image' : kind === 'audio' ? 'Audio' : kind === 'video' ? 'Video' : kind === 'text' ? 'Text' : '');

export const bytes = (n) => {
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
};

const hex = (buf, n = 16) => buf.subarray(0, n).toString('hex').replace(/(..)(?=.)/g, '$1 ');

export function entropy(buf) {
  const sample = buf.subarray(0, Math.min(buf.length, 262144));
  const counts = new Array(256).fill(0);
  for (const byte of sample) counts[byte]++;
  let h = 0;
  for (const c of counts) if (c) { const p = c / sample.length; h -= p * Math.log2(p); }
  return Math.round(h * 100) / 100;
}

export function strings(buf, limit = 8, min = 6) {
  const out = [];
  const re = /[\x20-\x7e]{%MIN%,}/g;
  const text = buf.subarray(0, Math.min(buf.length, 262144)).toString('latin1');
  for (const m of text.matchAll(new RegExp(re.source.replace('%MIN%', min), 'g'))) {
    out.push(m[0].trim());
    if (out.length >= limit) break;
  }
  return out.filter(Boolean);
}

const probe = (buf) => ({ magic: hex(buf, 16), entropy: entropy(buf) });

async function inspectImage(buf, ext) {
  const rows = [];
  const meta = {};
  if (ext === 'svg' || buf.toString('latin1', 0, 400).includes('<svg')) {
    const head = buf.toString('utf8', 0, Math.min(buf.length, 20000));
    const w = /<svg[^>]*\bwidth="([^"]+)"/i.exec(head)?.[1];
    const h = /<svg[^>]*\bheight="([^"]+)"/i.exec(head)?.[1];
    const view = /viewBox="([^"]+)"/i.exec(head)?.[1];
    rows.push(['Type', 'SVG vector']);
    if (w && h) rows.push(['Size', `${w} × ${h}`]);
    else if (view) rows.push(['ViewBox', view]);
    const nodes = (head.match(/<(path|circle|rect|line|polygon|text)\b/g) || []).length;
    rows.push(['Shapes', String(nodes)]);
    if (/<script\b/i.test(head)) return { detected: 'svg', rows, text: '', warnings: ['SVG carries a <script> block — it can run code in a browser'] };
    return { detected: 'svg', rows, text: '' };
  }
  try {
    const sharp = (await import('sharp')).default;
    const info = await sharp(buf, { limitInputPixels: 268402689 }).metadata();
    rows.push(['Format', String(info.format || ext).toUpperCase()]);
    if (info.width && info.height) rows.push(['Size', `${info.width} × ${info.height}`]);
    if (info.space) rows.push(['Colour', `${info.space}${info.channels ? ` · ${info.channels} ch` : ''}`]);
    if (info.depth) rows.push(['Depth', `${info.depth}-bit`]);
    if (info.density) rows.push(['Density', `${info.density} dpi`]);
    if (info.pages && info.pages > 1) rows.push(['Frames', String(info.pages)]);
    if (info.isProgressive) rows.push(['Encoding', 'progressive']);
    if (info.hasAlpha) rows.push(['Alpha', 'yes']);
    if (info.orientation && info.orientation > 1) rows.push(['Orientation', String(info.orientation)]);
    if (info.exif) rows.push(['EXIF', `${Buffer.isBuffer(info.exif) ? bytes(info.exif.length) : 'present'} — may hold GPS and device data`]);
    return { detected: String(info.format || 'image'), rows, meta };
  } catch (err) {
    rows.push(['Type', `${(ext || 'image').toUpperCase()} (header not readable: ${err.message.split('\n')[0].slice(0, 60)})`]);
    return { detected: 'image', rows, warnings: ['image could not be decoded — header only'] };
  }
}

function ffprobe(buf, ext) {
  return new Promise((resolve) => {
    const tmp = path.join(os.tmpdir(), `nxprobe-${crypto.randomUUID()}.${ext || 'bin'}`);
    try { fs.writeFileSync(tmp, buf); } catch { return resolve(null); }
    const done = (value) => { try { fs.unlinkSync(tmp); } catch { /* already gone */ } resolve(value); };
    execFile(
      'ffprobe',
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', tmp],
      { timeout: 8000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        if (err) return done(null);
        try { done(JSON.parse(stdout)); } catch { done(null); }
      }
    );
  });
}

const secs = (n) => {
  const t = Number(n);
  if (!Number.isFinite(t) || t <= 0) return '—';
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = Math.floor(t % 60);
  return h ? `${h}h ${m}m ${s}s` : m ? `${m}m ${s}s` : `${s}s`;
};

async function inspectMedia(buf, ext, kind) {
  const rows = [];
  const data = await ffprobe(buf, ext);
  if (!data) {
    rows.push(['Type', `${(ext || kind).toUpperCase()} (ffprobe unavailable — container only)`]);
    rows.push(['Entropy', `${probe(buf).entropy}/8`]);
    return { detected: kind, rows, warnings: ['no ffprobe here, so duration and codec are unknown'] };
  }
  const fmt = data.format || {};
  const streams = data.streams || [];
  const v = streams.find((s) => s.codec_type === 'video');
  const a = streams.find((s) => s.codec_type === 'audio');
  if (fmt.format_long_name) rows.push(['Container', fmt.format_long_name]);
  if (fmt.duration) rows.push(['Duration', secs(fmt.duration)]);
  if (fmt.bit_rate) rows.push(['Bitrate', `${Math.round(Number(fmt.bit_rate) / 1000)} kbps`]);
  if (v) {
    rows.push(['Video', `${v.codec_name}${v.width ? ` · ${v.width}×${v.height}` : ''}`]);
    if (v.r_frame_rate && v.r_frame_rate !== '0/0') {
      const [n, d] = v.r_frame_rate.split('/').map(Number);
      if (d) rows.push(['Frame rate', `${Math.round(n / d)} fps`]);
    }
    if (v.nb_frames) rows.push(['Frames', v.nb_frames]);
  }
  if (a) {
    rows.push(['Audio', `${a.codec_name}${a.channels ? ` · ${a.channels} ch` : ''}${a.sample_rate ? ` · ${Math.round(Number(a.sample_rate) / 1000)} kHz` : ''}`]);
  }
  const tags = fmt.tags || v?.tags || {};
  for (const key of ['title', 'artist', 'album', 'comment']) {
    if (tags[key]) rows.push([key[0].toUpperCase() + key.slice(1), String(tags[key]).slice(0, 60)]);
  }
  if (streams.length > 2) rows.push(['Streams', String(streams.length)]);
  return { detected: kind, rows };
}

function inspectFont(buf, ext) {
  const rows = [];
  const sig = buf.toString('latin1', 0, 4);
  rows.push(['Type', { '\x00\x01\x00\x00': 'TrueType', OTTO: 'OpenType (CFF)', 'ttcf': 'TrueType collection', 'wOFF': 'WOFF', 'wOF2': 'WOFF2', 'LP\x00\x00': 'EOT' }[sig] || `${ext.toUpperCase()} font`]);
  if (sig === '\x00\x01\x00\x00' || sig === 'OTTO' || sig === 'true') {
    const numTables = buf.readUInt16BE(4);
    rows.push(['Tables', String(numTables)]);
    for (let i = 0; i < numTables; i++) {
      const off = 12 + i * 16;
      if (off + 16 > buf.length) break;
      if (buf.toString('latin1', off, off + 4) === 'name') {
        const nameOff = buf.readUInt32BE(off + 8);
        const count = buf.readUInt16BE(nameOff + 2);
        const stringOff = nameOff + buf.readUInt16BE(nameOff + 4);
        for (let j = 0; j < Math.min(count, 40); j++) {
          const rec = nameOff + 6 + j * 12;
          const platform = buf.readUInt16BE(rec);
          const nameId = buf.readUInt16BE(rec + 6);
          const len = buf.readUInt16BE(rec + 8);
          const start = stringOff + buf.readUInt16BE(rec + 10);
          if (![1, 2, 4, 16].includes(nameId) || start + len > buf.length) continue;
          const raw = buf.subarray(start, start + len);
          const value = platform === 3 || platform === 0 ? raw.swap16().toString('utf16le') : raw.toString('latin1');
          if (!value.trim()) continue;
          const label = { 1: 'Family', 2: 'Style', 4: 'Full name', 16: 'Typographic family' }[nameId];
          if (!rows.some(([k]) => k === label)) rows.push([label, value.replace(/\0/g, '').trim()]);
        }
        break;
      }
    }
  }
  return { detected: 'font', rows };
}

const PE_MACHINE = { 0x14c: 'x86 (32-bit)', 0x8664: 'x64', 0x1c0: 'ARM', 0xaa64: 'ARM64', 0x200: 'Itanium' };
const PE_SUBSYSTEM = { 1: 'native', 2: 'GUI', 3: 'console', 9: 'Windows CE', 10: 'EFI' };

function inspectPe(buf) {
  const rows = [];
  try {
    const peOff = buf.readUInt32LE(0x3c);
    if (buf.toString('latin1', peOff, peOff + 4) !== 'PE\0\0') throw new Error('no PE header');
    const machine = buf.readUInt16LE(peOff + 4);
    const sections = buf.readUInt16LE(peOff + 6);
    const stamp = buf.readUInt32LE(peOff + 8);
    const subsystem = buf.readUInt16LE(peOff + 24 + 44);
    rows.push(['Format', `.${buf.readUInt16LE(peOff + 24) === 0x20b ? 'exe (PE32+)' : 'exe (PE32)'}`]);
    rows.push(['Target', PE_MACHINE[machine] || `machine 0x${machine.toString(16)}`]);
    rows.push(['Subsystem', PE_SUBSYSTEM[subsystem] || String(subsystem)]);
    rows.push(['Sections', String(sections)]);
    if (stamp) rows.push(['Compiled', new Date(stamp * 1000).toISOString().slice(0, 10)]);
    const names = [];
    const tableOff = peOff + 24 + 224 + (buf.readUInt16LE(peOff + 24) === 0x20b ? 0 : 0);
    for (let i = 0; i < Math.min(sections, 12); i++) {
      const off = tableOff + i * 40;
      if (off + 40 > buf.length) break;
      const n = buf.toString('latin1', off, off + 8).replace(/\0.*$/, '').trim();
      if (n) names.push(n);
    }
    if (names.length) rows.push(['Segments', names.join(', ')]);
    const warnings = [];
    if (/\.(scr|pif|com|hta|lnk)$/i.test('')) warnings.length = 0;
    return { detected: 'pe', rows, warnings };
  } catch (err) {
    return { detected: 'pe', rows: [['Type', `Windows binary (${err.message})`]], warnings: ['header not readable'] };
  }
}

function inspectElf(buf) {
  const bits = buf[4] === 2 ? 64 : 32;
  const type = buf.readUInt16LE(16);
  const machine = buf.readUInt16LE(18);
  const MACH = { 3: 'x86', 0x3e: 'x64', 0x28: 'ARM', 0xb7: 'ARM64', 0xf3: 'RISC-V', 8: 'MIPS', 0x15: 'PowerPC' };
  const TYPE = { 1: 'relocatable', 2: 'executable', 3: 'shared library', 4: 'core dump' };
  return {
    detected: 'elf',
    rows: [
      ['Format', `ELF ${bits}-bit`],
      ['Target', MACH[machine] || `machine ${machine}`],
      ['Kind', TYPE[type] || String(type)],
    ],
  };
}

function inspectMachO(buf) {
  const magic = buf.readUInt32BE(0);
  const le = magic === 0xcefaedfe || magic === 0xcffaedfe;
  const bits = magic === 0xfeedfacf || magic === 0xcffaedfe ? 64 : 32;
  const type = le ? buf.readUInt32LE(12) : buf.readUInt32BE(12);
  const TYPES = { 1: 'object', 2: 'executable', 6: 'dynamic library', 8: 'bundle' };
  return { detected: 'macho', rows: [['Format', `Mach-O ${bits}-bit`], ['Kind', TYPES[type] || String(type)], ['Platform', 'Apple']] };
}

function inspectBytecode(buf, ext) {
  const rows = [];
  let detected = ext;
  if (buf.toString('latin1', 0, 4) === '\0asm') {
    detected = 'wasm';
    rows.push(['Format', 'WebAssembly']);
    rows.push(['Version', String(buf.readUInt32LE(4))]);
    const names = [];
    let off = 8;
    const leb = () => { let result = 0, shift = 0, byte; do { byte = buf[off++]; result |= (byte & 0x7f) << shift; shift += 7; } while (byte & 0x80 && off < buf.length); return result; };
    while (off < buf.length && names.length < 12) {
      const id = buf[off++];
      const size = leb();
      names.push({ 1: 'type', 2: 'import', 3: 'function', 4: 'table', 5: 'memory', 6: 'global', 7: 'export', 8: 'start', 9: 'element', 10: 'code', 11: 'data', 12: 'datacount' }[id] || `sec${id}`);
      if (!Number.isFinite(size) || size < 0) break;
      off += size;
    }
    if (names.length) rows.push(['Sections', names.join(', ')]);
  } else if (buf.toString('latin1', 0, 4) === 'dex\n') {
    detected = 'dex';
    rows.push(['Format', 'Dalvik bytecode (Android)']);
    rows.push(['Version', buf.toString('latin1', 4, 7)]);
  } else if (buf.readUInt32BE(0) === 0xcafebabe) {
    detected = 'class';
    rows.push(['Format', 'Java class']);
    rows.push(['Class version', `${buf.readUInt16BE(6)}.${buf.readUInt16BE(4)}`]);
    const pool = buf.readUInt16BE(8);
    rows.push(['Constant pool', String(pool)]);
  } else if (buf.toString('latin1', 0, 4).startsWith('\x1bLua')) {
    detected = 'luac';
    rows.push(['Format', 'Lua bytecode']);
  } else {
    rows.push(['Type', `${(ext || 'bytecode').toUpperCase()}`]);
  }
  return { detected, rows };
}

function inspectSqlite(buf) {
  const rows = [];
  if (buf.toString('latin1', 0, 15) !== 'SQLite format 3') {
    return { detected: 'database', rows: [['Type', 'not a SQLite header']], warnings: ['database format not recognised'] };
  }
  const pageSize = buf.readUInt16BE(16) || 65536;
  const pages = buf.readUInt32BE(28);
  const version = buf.readUInt32BE(96);
  const encoding = { 1: 'UTF-8', 2: 'UTF-16le', 3: 'UTF-16be' }[buf.readUInt32BE(56)] || '?';
  rows.push(['Format', 'SQLite 3']);
  rows.push(['Pages', `${pages.toLocaleString()} × ${bytes(pageSize)}`]);
  rows.push(['Written by', `SQLite ${Math.floor(version / 1000000)}.${Math.floor(version / 1000) % 1000}.${version % 1000}`]);
  rows.push(['Encoding', encoding]);
  const text = buf.toString('latin1');
  const tables = [...text.matchAll(/CREATE TABLE\s+["`[]?([\w .-]+)["`\]]?/g)].map((m) => m[1].trim()).filter(Boolean);
  if (tables.length) rows.push(['Tables', [...new Set(tables)].slice(0, 12).join(', ')]);
  return { detected: 'sqlite', rows, text: '', parts: { tables: tables.length } };
}

function inspectOle2(buf) {
  const rows = [['Format', 'OLE2 compound file']];
  try {
    const sectorShift = buf.readUInt16LE(0x1e);
    rows.push(['Sector size', bytes(1 << sectorShift)]);
    const names = [];
    const text = buf.toString('utf16le');
    for (const candidate of ['WordDocument', 'Workbook', 'Book', 'PowerPoint Document', 'EncryptedPackage', '__properties_version1.0', 'Root Entry']) {
      if (text.includes(candidate)) names.push(candidate);
    }
    if (names.length) rows.push(['Streams', names.join(', ')]);
    const kind = names.includes('WordDocument') ? 'Word document (.doc)'
      : names.includes('Workbook') || names.includes('Book') ? 'Excel workbook (.xls)'
      : names.includes('PowerPoint Document') ? 'PowerPoint deck (.ppt)'
      : names.includes('EncryptedPackage') ? 'password-protected package'
      : 'OLE2 container';
    rows.unshift(['Type', kind]);
  } catch { rows.push(['Type', 'OLE2 container (header unreadable)']); }
  return { detected: 'ole2', rows };
}

function inspectIso(buf) {
  const rows = [];
  const pvd = 16 * 2048;
  if (buf.length < pvd + 2048 || buf.toString('latin1', pvd + 1, pvd + 6) !== 'CD001') {
    return { detected: 'iso', rows: [['Type', 'disk image (ISO 9660 volume not found)']], warnings: ['no ISO volume descriptor'] };
  }
  rows.push(['Format', 'ISO 9660']);
  rows.push(['Volume', buf.toString('latin1', pvd + 40, pvd + 72).replace(/\0+/g, '').trim() || '(unnamed)']);
  rows.push(['System', buf.toString('latin1', pvd + 8, pvd + 40).replace(/\0+/g, '').trim() || '—']);
  rows.push(['Blocks', buf.readUInt32LE(pvd + 80).toLocaleString()]);
  rows.push(['Created', buf.toString('latin1', pvd + 813, pvd + 830).replace(/\0+/g, '').trim()]);
  return { detected: 'iso', rows };
}

function bencode(buf) {
  let i = 0;
  let steps = 0;
  const guard = () => {
    if (i >= buf.length) throw new Error('truncated bencode');
    if (++steps > 100000) throw new Error('bencode too deep');
  };
  const parse = () => {
    guard();
    const c = buf[i];
    if (c === 0x69) {
      const end = buf.indexOf(0x65, i);
      if (end < 0) throw new Error('unterminated integer');
      const n = Number(buf.toString('latin1', i + 1, end));
      i = end + 1;
      return n;
    }
    if (c === 0x6c) {
      i++;
      const out = [];
      while (guard(), buf[i] !== 0x65) out.push(parse());
      i++;
      return out;
    }
    if (c === 0x64) {
      i++;
      const out = {};
      while (guard(), buf[i] !== 0x65) { const k = parse(); out[k] = parse(); }
      i++;
      return out;
    }
    const colon = buf.indexOf(0x3a, i);
    if (colon < 0) throw new Error('no string length');
    const len = Number(buf.toString('latin1', i, colon));
    if (!Number.isFinite(len) || len < 0) throw new Error('bad string length');
    const start = colon + 1;
    if (start + len > buf.length) throw new Error('string runs past the end');
    const value = buf.toString('utf8', start, start + len);
    i = start + len;
    return value;
  };
  return parse();
}

function inspectTorrent(buf) {
  const rows = [];
  try {
    const data = bencode(buf);
    const info = data.info || {};
    rows.push(['Format', 'BitTorrent metainfo']);
    if (info.name) rows.push(['Name', String(info.name)]);
    if (data.announce) rows.push(['Tracker', String(data.announce).replace(/^https?:\/\//, '').slice(0, 50)]);
    if (Array.isArray(info.files)) {
      rows.push(['Files', String(info.files.length)]);
      const total = info.files.reduce((sum, f) => sum + (f.length || 0), 0);
      rows.push(['Total', bytes(total)]);
    } else if (info.length) rows.push(['Total', bytes(info.length)]);
    if (info['piece length']) rows.push(['Piece size', bytes(info['piece length'])]);
    if (data.comment) rows.push(['Comment', String(data.comment).slice(0, 60)]);
  } catch (err) {
    rows.push(['Type', `torrent (bencode unreadable: ${err.message.slice(0, 40)})`]);
  }
  return { detected: 'torrent', rows };
}

function inspectMail(buf, ext) {
  const rows = [];
  const head = buf.toString('utf8', 0, Math.min(buf.length, 65536));
  if (ext === 'mbox') {
    rows.push(['Format', 'mbox mailbox']);
    rows.push(['Messages', String((head.match(/^From /gm) || []).length)]);
    return { detected: 'mbox', rows };
  }
  const [headerBlock, ...rest] = head.split(/\r?\n\r?\n/);
  const header = (key) => (new RegExp(`^${key}:\\s*(.+)$`, 'im').exec(headerBlock || '')?.[1] || '').trim();
  rows.push(['Format', 'MIME email']);
  if (header('Subject')) rows.push(['Subject', header('Subject').slice(0, 70)]);
  if (header('From')) rows.push(['From', header('From').replace(/<[^>]+>/, '').trim().slice(0, 50) || header('From').slice(0, 50)]);
  if (header('To')) rows.push(['To', header('To').slice(0, 50)]);
  if (header('Date')) rows.push(['Date', header('Date').slice(0, 40)]);
  const attachments = (rest.join('\n').match(/Content-Disposition:\s*attachment/gi) || []).length;
  if (attachments) rows.push(['Attachments', String(attachments)]);
  const body = rest.join('\n').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const warnings = [];
  if (/Content-Type:\s*text\/html/i.test(headerBlock || '')) warnings.push('HTML email — preview is stripped of markup');
  return { detected: 'eml', rows, text: body.slice(0, 600), warnings };
}

function inspectCalendar(buf) {
  const text = buf.toString('utf8');
  const events = (text.match(/BEGIN:VEVENT/g) || []).length;
  const rows = [['Format', 'iCalendar'], ['Events', String(events)]];
  const name = /X-WR-CALNAME:(.+)/.exec(text)?.[1];
  if (name) rows.push(['Calendar', name.trim().slice(0, 50)]);
  const starts = [...text.matchAll(/DTSTART[^:]*:(\d{8})/g)].map((m) => m[1]).sort();
  if (starts.length) {
    const fmt = (s) => `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}`;
    rows.push(['First', fmt(starts[0])]);
    rows.push(['Last', fmt(starts[starts.length - 1])]);
  }
  const todos = (text.match(/BEGIN:VTODO/g) || []).length;
  if (todos) rows.push(['Tasks', String(todos)]);
  return { detected: 'ics', rows, parts: { events } };
}

function inspectContacts(buf) {
  const text = buf.toString('utf8');
  const cards = (text.match(/BEGIN:VCARD/g) || []).length;
  const rows = [['Format', 'vCard'], ['Contacts', String(cards)]];
  const names = [...text.matchAll(/^FN:(.+)$/gm)].map((m) => m[1].trim()).slice(0, 5);
  if (names.length) rows.push(['Names', names.join(', ')]);
  const orgs = [...text.matchAll(/^ORG:(.+)$/gm)].map((m) => m[1].trim()).slice(0, 3);
  if (orgs.length) rows.push(['Organisation', orgs.join(', ')]);
  return { detected: 'vcf', rows, parts: { contacts: cards } };
}

function inspectCert(buf, ext) {
  const rows = [];
  const text = buf.toString('latin1');
  const blocks = [...text.matchAll(/-----BEGIN ([A-Z ]+)-----/g)].map((m) => m[1]);
  if (blocks.length) rows.push(['PEM blocks', [...new Set(blocks)].join(', ')]);
  const secret = blocks.some((b) => /PRIVATE KEY/.test(b));
  try {
    const cert = new crypto.X509Certificate(buf);
    rows.push(['Format', 'X.509 certificate']);
    rows.push(['Subject', cert.subject.replace(/\n/g, ', ').slice(0, 80)]);
    rows.push(['Issuer', cert.issuer.replace(/\n/g, ', ').slice(0, 80)]);
    rows.push(['Valid', `${cert.validFrom} → ${cert.validTo}`]);
    rows.push(['Expired', cert.validToDate && cert.validToDate < new Date() ? 'yes' : 'no']);
    if (cert.subjectAltName) rows.push(['Alt names', cert.subjectAltName.split(',').slice(0, 4).join(', ').slice(0, 80)]);
    rows.push(['Self-signed', cert.subject === cert.issuer ? 'yes' : 'no']);
    const warnings = cert.validToDate && cert.validToDate < new Date() ? ['certificate has expired'] : [];
    return { detected: 'certificate', rows, warnings };
  } catch {
    if (ext === 'pfx' || ext === 'p12') rows.push(['Format', 'PKCS#12 key bundle (encrypted)']);
    else if (!blocks.length) rows.push(['Type', `${(ext || 'key').toUpperCase()} — not a certificate we can parse`]);
    return {
      detected: 'certificate',
      rows,
      warnings: secret ? ['this file holds a PRIVATE KEY — never forward it, and rotate it if it has been shared'] : [],
    };
  }
}

function inspectOpaqueCompression(buf, ext) {
  const NAME = { bz2: 'bzip2', xz: 'xz', zst: 'zstd', lz4: 'lz4', cab: 'cabinet', arj: 'arj' };
  return {
    detected: ext,
    rows: [['Format', `${NAME[ext] || ext} stream`], ['Note', 'no decoder shipped for this one — type and size only']],
    warnings: [`${NAME[ext] || ext} cannot be listed here; ask for a .zip to see the contents`],
  };
}

function inspectUnknown(buf, ext) {
  const p = probe(buf);
  const rows = [
    ['Type', ext ? `.${ext} — no reader for this extension` : 'binary with no extension'],
    ['Magic', p.magic],
    ['Entropy', `${p.entropy}/8${p.entropy > 7.5 ? ' (packed or encrypted)' : ''}`],
  ];
  const found = strings(buf);
  if (found.length) rows.push(['Strings', found.slice(0, 4).map((s) => s.slice(0, 24)).join(' · ')]);
  return {
    detected: ext || 'binary',
    rows,
    text: found.join('\n'),
    warnings: [p.entropy > 7.5 ? 'high entropy: this may be encrypted or compressed' : 'no reader for this format — showing what the bytes say'],
  };
}

const starts = (buf, ...bytesArr) => bytesArr.every((b, i) => buf[i] === b);
const ascii = (buf, off, s) => buf.length >= off + s.length && buf.toString('latin1', off, off + s.length) === s;

export async function inspectByFormat(buf, { ext = '', kind = '' } = {}) {
  const family = familyOf(ext, kind);
  const wrap = (r) => ({ family: family || r.family || 'Binary', entries: [], text: '', warnings: [], ...r });

  try {
    if (ascii(buf, 0, 'MZ') && buf.length > 64) return wrap({ ...inspectPe(buf), family: 'Executable' });
    if (starts(buf, 0x7f, 0x45, 0x4c, 0x46)) return wrap({ ...inspectElf(buf), family: 'Executable' });
    const cafebabe = starts(buf, 0xca, 0xfe, 0xba, 0xbe) && !(buf.length > 8 && buf.readUInt32BE(4) >= 45 && buf.readUInt32BE(4) < 100);
    if (starts(buf, 0xfe, 0xed, 0xfa, 0xce) || starts(buf, 0xcf, 0xfa, 0xed, 0xfe) || cafebabe) return wrap({ ...inspectMachO(buf), family: 'Executable' });
    if (ascii(buf, 0, 'SQLite format 3')) return wrap({ ...inspectSqlite(buf), family: 'Database' });
    if (starts(buf, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)) return wrap({ ...inspectOle2(buf), family: 'Document' });
    if (ascii(buf, 0, '%PDF')) return wrap({ ...inspectUnknown(buf, 'pdf'), family: 'Document' });

    if (family === 'Image' || kind === 'image') return wrap(await inspectImage(buf, ext));
    if (family === 'Audio' || family === 'Video' || kind === 'audio' || kind === 'video') {
      return wrap({ ...(await inspectMedia(buf, ext, family === 'Audio' ? 'audio' : 'video')), family: family || 'Media' });
    }
    if (family === 'Font') return wrap(inspectFont(buf, ext));
    if (family === 'Bytecode') return wrap({ ...inspectBytecode(buf, ext), family: 'Bytecode' });
    if (family === 'Database') return wrap({ ...inspectSqlite(buf), family: 'Database' });
    if (family === 'Disk image') return wrap({ ...inspectIso(buf), family: 'Disk image' });
    if (family === 'Torrent') return wrap({ ...inspectTorrent(buf), family: 'Torrent' });
    if (family === 'Mail') return wrap({ ...inspectMail(buf, ext), family: 'Mail' });
    if (family === 'Calendar') return wrap({ ...inspectCalendar(buf), family: 'Calendar' });
    if (family === 'Contacts') return wrap({ ...inspectContacts(buf), family: 'Contacts' });
    if (family === 'Certificate') return wrap({ ...inspectCert(buf, ext), family: 'Certificate' });
    if (['bz2', 'xz', 'zst', 'lz4', 'cab', 'arj'].includes(ext)) return wrap({ ...inspectOpaqueCompression(buf, ext), family: 'Archive' });
    if (family === 'Ebook') {
      return wrap({
        detected: ext,
        family: 'Ebook',
        rows: [['Type', `${ext.toUpperCase()} ebook`], ['Note', ext === 'mobi' || ext === 'azw' ? 'PalmDOC container' : 'container']],
      });
    }
    if (family === 'Installer' || family === 'Package') {
      return wrap({ ...inspectUnknown(buf, ext), family });
    }

    if (family === 'Executable') return wrap({ ...inspectUnknown(buf, ext), family });

    return wrap(inspectUnknown(buf, ext));
  } catch (err) {
    return wrap({ detected: ext || 'binary', rows: [['Type', `${ext || 'file'} — reader failed: ${err.message.slice(0, 60)}`]], warnings: ['could not finish reading this format'] });
  }
}

// ── inspector (was fileInspector) ──
// Archives are read from their own directory; document text is inflated
// one named entry at a time under the LIMITS caps. Output is a report
// object; rendering lives in the .inspect command.

export const LIMITS = {
  download: 64 * 1024 * 1024, // refuse to hold more than this in memory
  entry: 24 * 1024 * 1024, // one inflated entry
  total: 96 * 1024 * 1024, // all inflation together
};

const EXEC = /\.(exe|scr|com|bat|cmd|msi|pif|dll|hta|lnk)$/i;
const SCRIPT = /\.(js|jse|vbs|vbe|wsf|wsh|ps1|jar|apk|sh|py)$/i;
const MACRO = /\.(docm|xlsm|pptm|xlam|dotm)$/i;
const DOUBLE = /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|txt|csv|mp4|mp3)\.(exe|scr|bat|cmd|js|vbs|com|msi|pif|hta)$/i;
const NESTED = /\.(zip|rar|7z|tar|gz|tgz|bz2|xz|jar|apk|docx|xlsx|pptx)$/i;

const escapesRoot = (name) => {
  const n = String(name || '').replace(/\\/g, '/');
  if (!n) return false;
  if (n.startsWith('/')) return true;
  if (/^[a-z]:\//i.test(n)) return true;
  return n.split('/').includes('..');
};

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
  if (b.length >= 2 && ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff))) return 'text'; // UTF-16
  const probe = b.subarray(0, 4096);
  if (!probe.includes(0)) return 'text';
  return 'binary';
}

const u16 = (b, o) => b.readUInt16LE(o);
const u32 = (b, o) => b.readUInt32LE(o);
const u64 = (b, o) => Number(b.readBigUInt64LE(o));

export function listZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (u32(buf, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('no zip central directory found');

  let count = u16(buf, eocd + 10);
  let cdOffset = u32(buf, eocd + 16);
  let cdSize = u32(buf, eocd + 12);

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

const decodeXml = (s) =>
  String(s)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d))
    .replace(/&amp;/g, '&');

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

  return { kind, entries, meta, parts, text: text.trim() };
}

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

  let text = '';
  let inflated = 0;
  const streamRe = /stream\r?\n/g;
  let m;
  while ((m = streamRe.exec(raw)) && inflated < 12) {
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
    text: text.replace(/\s+/g, ' ').trim(),
  };
}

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
  const nested = files.filter((e) => e.nested);
  if (nested.length) warnings.push(`${nested.length} nested container${nested.length === 1 ? '' : 's'} (${nested[0].name.split('/').pop()})`);
  const escapes = files.filter((e) => e.escape);
  if (escapes.length) warnings.push(`${escapes.length} entr${escapes.length === 1 ? 'y' : 'ies'} escape${escapes.length === 1 ? 's' : ''} the archive root (${escapes[0].name})`);
  if (ratio > 200 && totalRaw > 50 * 1024 * 1024) warnings.push(`expansion ratio ${Math.round(ratio)}:1 — possible zip bomb`);

  const byExt = {};
  for (const f of files) {
    const e = extOf(f.name) || 'none';
    byExt[e] = (byExt[e] || 0) + 1;
  }
  const topExt = Object.entries(byExt).sort((a, b) => b[1] - a[1]).slice(0, 6);

  return {
    kind,
    entries: files.map((e) => ({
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

export async function inspectBuffer(buf, { name = '', mimetype = '', declaredPages = 0 } = {}) {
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
      if (entries.some((e) => e.name === 'META-INF/container.xml') || ext === 'epub') {
        const listing = entries.map((e) => ({ name: e.name, size: e.size, dir: e.dir, flag: '' }));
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
        return { ...base, ...doc, detected: doc.kind, text: doc.text, entries: entries.map((e) => ({ name: e.name, size: e.size, dir: e.dir, flag: '' })) };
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
        text: sniff(inner) === 'text' ? inner.toString('utf8') : '',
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
      return { ...base, detected: 'text', parts, text };
    }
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

export { extOf };
