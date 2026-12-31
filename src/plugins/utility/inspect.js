// Untrusted files: identify by magic bytes, list archives without
// unpacking, extract text under a byte cap. Nothing executed or written.
import { inspectBuffer, LIMITS, bytes } from '../../lib/fileFormats.js';
import brand from '../../../config/brand.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: '🔍 Inspect a document or archive sent to the bot: list its contents, extract text, flag anything risky. Usage: .inspect (reply to the file)',
  message: 'Inspection · read without opening',
  message2: '{value} flag{value2}',
  footer: '{name} · {value} MB read cap',
  message3: 'Contents',
  title: 'What is inside',
  message4: 'Extracted text',
  title2: 'What it says',
  footer2: '{text} characters read',
  title3: 'No readable text',
  footer3: 'nothing extracted',
  message5: 'Files: {value}{value2}{value3}',
  message6: 'Pages: {pages}',
  replyHint: 'Reply to a file with `{prefix}inspect`.',
  message7: 'That file is {value}. I inspect up to {value2} — anything larger would have to sit in memory whole.',
  failed: 'I could not download that file: {error}',
  error: 'The file came back empty — nothing to inspect.',
  message8: 'Downloaded {value}, over the {value2} cap. Refusing to hold it in memory.',
  message9: 'Overview',
  message10: '{name} · inspect',
  note: ' · {value} folders',
  note2: ' · {value}× ratio',
  note3: ' (+{value} folders)',
  fullListAttached: ' · full list attached',
  note4: ' · unpacked {value}',
};

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const FLAG_TONE = { exec: 'bad', escape: 'bad', macro: 'warn', link: 'warn', nested: 'warn', script: 'muted' };

// What a card can paint before the relay starts dropping it. This is a render
// budget, not a cap on the answer: anything past it is sent as a text file, so
// the full listing and the full extracted text always leave the bot.
const CARD_ROWS = 200;
const CARD_TEXT = 4000;

function row(label, value) {
  return `<div class="row"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
}

/** Find the document this command should read. */
function pickTarget(m) {
  const direct = m.message?.documentMessage;
  if (direct) return { doc: direct, download: () => m.download() };
  const q = m.quoted;
  const quotedDoc = q?.message?.documentMessage || q?.message?.documentWithCaptionMessage?.message?.documentMessage;
  if (quotedDoc) return { doc: quotedDoc, download: () => q.download() };
  // Any other attachment still has a size and a type worth reporting.
  if (m.hasMedia) return { doc: { fileName: m.type || 'attachment', mimetype: m.mimeType, fileLength: null }, download: () => m.download(), generic: true };
  if (q?.message && Object.keys(q.message).length) {
    const type = Object.keys(q.message)[0];
    return { doc: { fileName: type, mimetype: q.mime || '' }, download: () => q.download(), generic: true };
  }
  return null;
}



/** Filename stem for the attached full listing / full text. */
function baseName(report) {
  const stem = String(report.name || 'file').replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_').slice(0, 40);
  return stem || 'file';
}

/** The complete listing, as plain text: every entry, no truncation. */
function listingText(r) {
  const head = [
    `${r.name} · ${bytes(r.size)} · ${r.detected}`,
    `${r.entries.length} entr${r.entries.length === 1 ? 'y' : 'ies'}${r.stats?.folders ? fill(TEXT.note3, { value: r.stats.folders }) : ''}`,
    '',
  ];
  const rows = r.entries.map((e) => `${e.flag ? `[${e.flag}] ` : ''}${e.name}${e.dir ? '/' : `  ${bytes(e.size)}`}`);
  return [...head, ...rows].join('\n');
}



/**
 * Plain-text form. `cap` exists only for the card's fallback label and for a
 * single chat message; `.inspect text` passes Infinity and gets everything,
 * spilling to a file when it will not fit in one message.
 */
function textReport(report, cap = 3000) {
  const r = report;
  const lines = [`📄 *${r.name}*`, `${bytes(r.size)} · ${r.detected.toUpperCase()}${r.mime ? ` · ${r.mime}` : ''}`];
  if (r.stats?.files != null) lines.push(fill(TEXT.message5, { value: r.stats.files, value2: r.stats.folders ? fill(TEXT.note3, { value: r.stats.folders }) : '', value3: r.stats.totalRaw ? fill(TEXT.note4, { value: bytes(r.stats.totalRaw) }) : '' }));
  if (r.pages) lines.push(fill(TEXT.message6, { pages: r.pages }));
  if (r.warnings.length) lines.push('', ...r.warnings.map((w) => `⚠️ ${w}`));
  if (r.entries.length) {
    lines.push('', ...r.entries.map((e) => `• ${e.name}${e.dir ? '/' : ` — ${bytes(e.size)}`}${e.flag ? ` [${e.flag}]` : ''}`));
  }
  if (r.text) lines.push('', r.text);
  const out = lines.join('\n');
  return out.length > cap ? `${out.slice(0, cap)}\n…` : out;
}

export default {
  name: 'inspect',
  aliases: ['fileinfo', 'archive', 'docinfo'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ sock, m, args }) => {
    const target = pickTarget(m);
    if (!target) {
      return await m.reply.info(
        fill(TEXT.replyHint, { prefix: args?.prefix || '.' })
      );
    }

    const declared = Number(target.doc?.fileLength || 0);
    const name = target.doc?.fileName || target.doc?.mimetype?.split('/').pop() || 'attachment';
    if (declared > LIMITS.download) {
      return await m.reply.warn(
        fill(TEXT.message7, { value: bytes(declared), value2: bytes(LIMITS.download) })
      );
    }

    let buffer;
    try {
      buffer = await target.download();
    } catch (err) {
      return await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
    if (!buffer?.length) return await m.reply.error(TEXT.error);
    if (buffer.length > LIMITS.download) {
      return await m.reply.warn(fill(TEXT.message8, { value: bytes(buffer.length), value2: bytes(LIMITS.download) }));
    }

    const report = await inspectBuffer(buffer, {
      name,
      mimetype: target.doc?.mimetype || '',
      declaredPages: Number(target.doc?.pageCount || 0),
    });

    const stem = baseName(report);
    const sendFile = (body, suffix) => sock.sendMessage(m.from, {
      document: Buffer.from(body, 'utf8'),
      fileName: `${stem}-${suffix}.txt`,
      mimetype: 'text/plain',
    }, { quoted: m });

    if (String(args?.[0] || '').toLowerCase() === 'text') {
      const body = textReport(report, Infinity);
      // One message holds what it holds; past that the whole thing goes out as
      // a file rather than a truncated message pretending to be the answer.
      if (body.length <= 3500) return await sock.sendMessage(m.from, { text: body }, { quoted: m });
      return await sendFile(body, 'inspect');
    }

    // Whatever the card cannot paint still leaves the bot, as a text file.
    const attachOverflow = async () => {
      try {
        if (report.entries.length > CARD_ROWS) await sendFile(listingText(report), 'contents');
        if (report.text.length > CARD_TEXT) await sendFile(report.text, 'text');
      } catch (err) {
        console.warn('[inspect] full listing could not be attached:', err.message);
      }
    };

    await attachOverflow();
    return await sock.sendMessage(m.from, { text: textReport(report) }, { quoted: m });
  },
};
