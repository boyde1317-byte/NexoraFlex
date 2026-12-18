// Untrusted files: identify by magic bytes, list archives without
// unpacking, extract text under a byte cap. Nothing executed or written.
import { inspectBuffer, LIMITS, bytes } from '../../lib/fileInspector.js';
import { sendHtmlCard, htmlShell } from '../../lib/htmlCard.js';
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
  replyHint: '🔍 *Inspect*\n\nReply to a document or archive with *{prefix}inspect*, or send the file with the command as its caption.\n\nI read the structure without unpacking it: file lists, page and sheet counts, extracted text, and a warning for anything executable or macro-enabled.',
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

function overviewHTML(report) {
  const r = report;
  const kindLine = {
    zip: 'ZIP archive', tar: 'TAR archive', 'tar.gz': 'TAR.GZ archive', gzip: 'GZIP stream',
    rar: 'RAR archive', '7z': '7Z archive', pdf: 'PDF document', docx: 'Word document',
    xlsx: 'Excel workbook', pptx: 'PowerPoint deck', text: 'Plain text', image: 'Image',
    audio: 'Audio', video: 'Video', binary: 'Binary file', ooxml: 'Office document',
  }[r.detected] || (r.family ? `${r.family} · ${r.detected}` : r.detected);

  const rows = [row('Type', kindLine), row('Size', bytes(r.size))];
  // Format-layer rows come pre-labelled, in the order the reader found them.
  for (const [label, value] of r.rows || []) {
    if (!rows.some((existing) => existing.includes(`>${esc(label)}<`))) rows.push(row(label, value));
  }
  if (r.mime) rows.push(row('MIME', r.mime));
  if (r.stats?.files != null) rows.push(row('Files', `${r.stats.files}${r.stats.folders ? fill(TEXT.note, { value: r.stats.folders }) : ''}`));
  if (r.stats?.totalRaw) rows.push(row('Unpacked', `${bytes(r.stats.totalRaw)}${r.stats.ratio > 1.05 ? fill(TEXT.note2, { value: r.stats.ratio.toFixed(1) }) : ''}`));
  if (r.stats?.unpacked) rows.push(row('Unpacked', bytes(r.stats.unpacked)));
  if (r.pages) rows.push(row('Pages', String(r.pages)));
  if (r.parts?.slides) rows.push(row('Slides', String(r.parts.slides)));
  if (r.parts?.sheets) rows.push(row('Sheets', `${r.parts.sheets}${r.parts.sheetNames?.length ? ` · ${r.parts.sheetNames.slice(0, 3).join(', ')}` : ''}`));
  if (r.parts?.words) rows.push(row('Words', String(r.parts.words)));
  if (r.parts?.rows) rows.push(row('Rows', `${r.parts.rows} × ${r.parts.columns || '?'}`));
  if (r.parts?.lines) rows.push(row('Lines', String(r.parts.lines)));
  if (r.parts?.images) rows.push(row('Images', String(r.parts.images)));
  if (r.parts?.attachments) rows.push(row('Attachments', String(r.parts.attachments)));
  if (r.meta?.author) rows.push(row('Author', r.meta.author));
  if (r.meta?.title) rows.push(row('Title', r.meta.title));
  if (r.meta?.producer) rows.push(row('Producer', r.meta.producer));
  if (r.stats?.topExt?.length) rows.push(row('Inside', r.stats.topExt.map(([e, n]) => `${e}×${n}`).join(' · ')));

  const verdict = r.warnings.length
    ? `<p class="lead" style="color:#f5b04c">${esc(r.warnings[0])}${r.warnings.length > 1 ? ` <em>+${r.warnings.length - 1} more</em>` : ''}</p>`
    : `<p class="lead">Nothing in here looks dangerous.</p>`;

  return htmlShell({
    eyebrow: TEXT.message,
    title: esc(r.name.length > 34 ? `${r.name.slice(0, 31)}…` : r.name),
    lead: verdict,
    live: r.warnings.length ? fill(TEXT.message2, { value: r.warnings.length, value2: r.warnings.length === 1 ? '' : 's' }) : 'clean',
    liveTone: r.warnings.length ? 'warn' : 'ok',
    body: `<section class="panel">${rows.join('')}</section>`,
    footerLeft: fill(TEXT.footer, { name: brand.name, value: LIMITS.download / 1024 / 1024 }),
    footerRight: brand.contact?.username ? `@${brand.contact.username}` : '',
    footerHref: brand.contact?.link || '',
  });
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

function contentsHTML(report) {
  const r = report;
  if (r.entries.length) {
    const shown = r.entries.slice(0, CARD_ROWS);
    const rows = shown.map((e) => {
      const tone = FLAG_TONE[e.flag] || '';
      const name = e.name.length > 42 ? `${e.name.slice(0, 39)}…` : e.name;
      return `<div class="row"><span class="mono ${tone}">${esc(name)}${e.flag ? ` <em>${esc(e.flag)}</em>` : ''}</span><b>${e.dir ? '—' : bytes(e.size)}</b></div>`;
    }).join('');
    const more = r.entries.length > shown.length
      ? `<p class="lead">+${r.entries.length - shown.length} more, all of them in the attached ${esc(baseName(r))}-contents.txt</p>`
      : '';
    return htmlShell({
      eyebrow: TEXT.message3,
      title: TEXT.title,
      body: `<section class="panel">${rows}</section>${more}`,
      footerLeft: `${r.entries.length} entr${r.entries.length === 1 ? 'y' : 'ies'}${r.entries.length > CARD_ROWS ? TEXT.fullListAttached : ''}`,
      footerRight: '',
    });
  }
  if (r.text) {
    const preview = esc(r.text.slice(0, CARD_TEXT));
    const clipped = r.text.length > CARD_TEXT;
    return htmlShell({
      eyebrow: TEXT.message4,
      title: TEXT.title2,
      body: `<section class="panel"><p class="lead mono" style="white-space:pre-wrap">${preview}${clipped ? '…' : ''}</p></section>`
        + (clipped ? `<p class="lead">The whole ${r.text.length} characters are in the attached ${esc(baseName(r))}-text.txt</p>` : ''),
      footerLeft: fill(TEXT.footer2, { text: r.text.length }),
      footerRight: '',
    });
  }
  return htmlShell({
    eyebrow: TEXT.message3,
    title: TEXT.title3,
    body: `<section class="panel"><p class="lead">This file carries no text we can pull out — the summary above is everything it exposes.</p></section>`,
    footerLeft: TEXT.footer3,
    footerRight: '',
  });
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

    try {
      const result = await sendHtmlCard(sock, m.from, {
        lead: `> 🔍 ${report.name} · ${bytes(report.size)}`,
        tabs: [
          { id: 'overview', header: TEXT.message9, html: overviewHTML(report) },
          { id: 'contents', header: TEXT.message3, html: contentsHTML(report) },
        ],
        screenTitle: fill(TEXT.message10, { name: brand.name }),
        fallbackText: textReport(report),
        submessages: true,
      });
      if (!result.ok) console.warn('[inspect] card relay failed:', result.error);
      await attachOverflow();
      return result;
    } catch (err) {
      console.error('[inspect] card build failed, text sent:', err.message);
      await attachOverflow();
      return await sock.sendMessage(m.from, { text: textReport(report) }, { quoted: m });
    }
  },
};
