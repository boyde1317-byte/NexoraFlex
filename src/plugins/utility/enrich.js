import {
  selectMenu,
  richCodeCard,
  richTableCard,
  copyResultCard,
  mixedCard,
} from '../../lib/interactiveKit.js';
import { getDisplayName } from '../../lib/displayName.js';
import { FANCY_FONTS, toFancy } from '../../lib/fancyFonts.js';
import {
  buildFakeOrderQuote,
  buildFakeAudioQuote,
  buildFakeLiveLocationQuote,
  buildFakeDocumentQuote,
  buildFakeImageQuote,
  buildFakeGifQuote,
  buildFakeProductQuote,
  buildFakeGroupInviteQuote,
  buildFakePaymentQuote,
  buildFakeNewsletterQuote,
  buildFakeNewsletterFollowerQuote,
  buildFakeEventQuote,
  buildFakePollQuote,
  buildFakeStickerPackQuote,
} from '../../lib/waUtils.js';
import { getChannelPill } from '../../lib/menuContext.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: '✨ Render text as a rich message — pick a style interactively. Usage: .enrich <text>',
  message: 'That enrichment expired — picks stay fresh for 10 minutes.\n\nRun the command again with your text.',
  message2: 'ENRICH',
  message3: 'Turn any text into a rich WhatsApp message.\n\nExample: `{prefix}enrich hello world`\nThen pick a style: bold, italic, monospace, strikethrough, 11 fancy Unicode fonts, contact card, code card, table, copy card, buttons, or a cosmetic quote strip (newsletter, follow channel, order, voice note, location, event, poll, sticker pack, document, image, GIF, product, group invite, payment).',
  tooBig: 'Text too long for enrichment (max {max} characters).',
  text: 'Choose a rich style for:\n\n" {preview} "',
  title: '✨ Message Enricher',
  title2: '{length} characters',
  footer: '✦ {botName} Enrich — picks expire in 10 minutes',
  title3: '🎨 Pick a style',
  title4: '📝 Text formatting',
  title5: '✨ Bold',
  rowDescription: 'Bold the whole text',
  title6: '🌊 Italic',
  rowDescription2: 'Italic the whole text',
  title7: '🔠 Monospace',
  rowDescription3: 'Fixed-width font block',
  title8: '🪄 Strikethrough',
  rowDescription4: 'Struck-through text',
  title9: '🃏 Rich cards',
  title10: '📇 Contact Card',
  rowDescription5: 'Send it as a real contact',
  title11: '💻 Code Card',
  rowDescription6: 'Syntax-highlighted code block',
  title12: '📊 Table Card',
  rowDescription7: 'Lines → rows, commas/pipes → columns',
  title13: '📋 Copy Card',
  rowDescription8: 'One-tap copy-to-clipboard button',
  title14: '🔘 Buttons Card',
  rowDescription9: 'Action buttons + copy button',
  title15: '🧵 Quote Strip',
  rowDescription10: 'Sent as a contact-card quote of you',
  title16: '🔤 Fancy fonts',
  title17: '🧵 Quote styles',
  title18: '📢 Newsletter',
  rowDescription11: 'Quote strip as a channel admin invite',
  title19: '📣 Follow Channel',
  rowDescription12: 'Quote strip as a channel follow card',
  title20: '🧾 Order',
  rowDescription13: 'Quote strip as a catalog order',
  title21: '🎵 Voice Note',
  rowDescription14: 'Quote strip as a voice note',
  title22: '📍 Live Location',
  rowDescription15: 'Quote strip as a live location card',
  title23: '📅 Event',
  rowDescription16: 'Quote strip as a calendar event',
  title24: '📊 Poll',
  rowDescription17: 'Quote strip as a poll card',
  title25: '🧩 Sticker Pack',
  rowDescription18: 'Quote strip as a sticker pack card',
  title26: '📄 Document',
  rowDescription19: 'Quote strip as a document',
  title27: '🖼️ Image',
  rowDescription20: 'Quote strip as a photo',
  title28: '🎬 GIF',
  rowDescription21: 'Quote strip as an animated GIF',
  title29: '🛍️ Product',
  rowDescription22: 'Quote strip as a catalog product',
  title30: '👥 Group Invite',
  rowDescription23: 'Quote strip as a group invite card',
  title31: '💳 Payment',
  rowDescription24: 'Quote strip as a payment note',
  message4: 'Enriched Contact',
  caption: '💻 Enriched code block',
  footer2: '✦ {botName} Enrich',
  failed: 'Could not build a table from that text.',
  title32: '📊 Enriched Table',
  text2: 'Your enriched message is ready — tap below to copy it:',
  label: '📋 Copy Text',
  title33: '✨ Enriched',
  label2: '🎛️ Pick Another Style',
  error: 'Unknown enrichment style "{style}".',
};

/* ── Pending-text store ────────────────────────────────────────────────────
 * Keyed by sender + short random id. Entries expire after 10 minutes; the
 * map is swept on every touch so it can never grow unbounded. */
const TTL_MS = 10 * 60 * 1000;
const pending = new Map();

function sweep() {
  const now = Date.now();
  for (const [k, v] of pending) if (now - v.ts > TTL_MS) pending.delete(k);
}
function saveText(sender, text) {
  sweep();
  const key = Math.random().toString(36).slice(2, 7);
  pending.set(`${sender}|${key}`, { text, ts: Date.now() });
  return key;
}
function loadText(sender, key) {
  sweep();
  // Non-consuming: after a render the text stays available so the user can
  // pick another style (or "Pick Another Style" on the buttons card reopens
  // the picker). The TTL sweep is the only cleanup.
  return pending.get(`${sender}|${key}`)?.text || null;
}

/* ── Style helpers ─────────────────────────────────────────────────────── */

function detectLanguage(code) {
  const t = code.trim();
  if (/^[{[]/.test(t)) { try { JSON.parse(t); return 'json'; } catch { /* not json */ } }
  if (/^\s*<([a-z!])/i.test(t)) return 'html';
  if (/\b(def |import |class |elif )\b/.test(t)) return 'python';
  if (/\b(function|const|let|=>|require\()/.test(t)) return 'javascript';
  return 'javascript';
}

function buildVcard(name, number) {
  const tel = number.startsWith('+') ? number : `+${number}`;
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:;${name};;;`,
    `FN:${name}`,
    `item1.TEL;waid=${number.replace(/^\+/, '')}:${tel}`,
    'item1.X-ABLabel:Enriched by NEXORA',
    'END:VCARD',
  ].join('\n');
}

export default {
  name: 'enrich',
  aliases: ['stylish'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 3000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const first = (args[0] || '').trim();

    /* ── Picker reply: `.enrich <style>-<key>` ── */
    const pick = first.match(/^(bold|italic|mono|strike|contact|code|table|copy|buttons|quote|redo|serif|sans|italics|script|gothic|double|fmono|smallcaps|fullwidth|circled|outlined|qnewsletter|qfollow|qorder|qaudio|qlocation|qevent|qpoll|qstickerpack|qdocument|qimage|qgif|qproduct|qgroup|qpayment)-([a-z0-9]{4,8})$/);
    if (pick) {
      const [, style, key] = pick;
      const text = loadText(m.sender, key);
      if (!text) {
        return await m.reply.info(
          TEXT.message,
          TEXT.message2
        );
      }
      if (style === 'redo') return await showPicker(m, sock, p, text, key);
      return await render(m, sock, style, text, key, p);
    }

    /* ── Fresh request: stash text, show the picker ── */
    const text = args.join(' ').trim();
    if (!text) {
      return await m.reply.info(
        fill(TEXT.message3, { prefix: p }),
        TEXT.message2
      );
    }
    if (text.length > 3500) {
      return await m.reply.error(fill(TEXT.tooBig, { max: 3500 }));
    }
    const key = saveText(m.sender, text);
    return await showPicker(m, sock, p, text, key);
  },
};

/* ── Quote-style registry ──────────────────────────────────────────────────
 * Each entry turns the user's text into a synthetic `quoted` of a different
 * message type (the same cosmetic-quote pattern as the contact strip).
 * The text itself is sent as the body — the quote is pure decoration. */
const QUOTE_BUILDERS = {
  qnewsletter: (t) => {
    // Channel from the configured pill (.setchannel) when present, so the
    // invite strip always shows the owner's real channel; builder defaults
    // otherwise. caption carries the user's text onto the invite card.
    let pill = null;
    try { pill = getChannelPill()?.forwardedNewsletterMessageInfo; } catch { /* default */ }
    return buildFakeNewsletterQuote({
      ...(pill?.newsletterJid ? { newsletterJid: pill.newsletterJid, newsletterName: pill.newsletterName } : {}),
      caption: t.slice(0, 80),
    });
  },
  qfollow:   (t) => buildFakeNewsletterFollowerQuote({ caption: t.slice(0, 80) }),
  qorder:    (t) => buildFakeOrderQuote({ title: t.slice(0, 60), orderTitle: t.slice(0, 40) }),
  qaudio:    ()  => buildFakeAudioQuote({ ptt: true }),
  qlocation: (t) => buildFakeLiveLocationQuote({ caption: t.slice(0, 60) }),
  qevent:    (t) => buildFakeEventQuote({ name: t.slice(0, 60), description: t.slice(0, 100) }),
  qpoll:     (t) => buildFakePollQuote({ name: t.slice(0, 60) }),
  qstickerpack: (t) => buildFakeStickerPackQuote({ name: t.slice(0, 40), description: t.slice(0, 100) }),
  qdocument: (t) => buildFakeDocumentQuote({ title: t.slice(0, 40), fileName: t.slice(0, 40) }),
  qimage:    ()  => buildFakeImageQuote({}),
  qgif:      (t) => buildFakeGifQuote({ caption: t.slice(0, 60) }),
  qproduct:  (t) => buildFakeProductQuote({ title: t.slice(0, 30), description: t.slice(0, 80) }),
  qgroup:    (t) => buildFakeGroupInviteQuote({ groupName: t.slice(0, 35), caption: t.slice(0, 60) }),
  qpayment:  (t) => buildFakePaymentQuote({ note: t.slice(0, 60) }),
};

/* ── Picker ─────────────────────────────────────────────────────────────── */
async function showPicker(m, sock, p, text, key) {
  const preview = text.length > 80 ? text.slice(0, 77) + '…' : text;
  return await selectMenu(sock, m.from, {
    text: fill(TEXT.text, { preview }),
    title: TEXT.title,
    subtitle: fill(TEXT.title2, { length: text.length }),
    footer: fill(TEXT.footer, { botName: brand.name }),
  }, TEXT.title3, [
    {
      title: TEXT.title4,
      rows: [
        { id: `${p}enrich bold-${key}`,    title: TEXT.title5,          description: TEXT.rowDescription },
        { id: `${p}enrich italic-${key}`,  title: TEXT.title6,        description: TEXT.rowDescription2 },
        { id: `${p}enrich mono-${key}`,    title: TEXT.title7,     description: TEXT.rowDescription3 },
        { id: `${p}enrich strike-${key}`,  title: TEXT.title8, description: TEXT.rowDescription4 },
      ],
    },
    {
      title: TEXT.title9,
      rows: [
        { id: `${p}enrich contact-${key}`, title: TEXT.title10,  description: TEXT.rowDescription5 },
        { id: `${p}enrich code-${key}`,    title: TEXT.title11,     description: TEXT.rowDescription6 },
        { id: `${p}enrich table-${key}`,   title: TEXT.title12,    description: TEXT.rowDescription7 },
        { id: `${p}enrich copy-${key}`,    title: TEXT.title13,    description: TEXT.rowDescription8 },
        { id: `${p}enrich buttons-${key}`, title: TEXT.title14, description: TEXT.rowDescription9 },
        { id: `${p}enrich quote-${key}`,   title: TEXT.title15,   description: TEXT.rowDescription10 },
      ],
    },
    {
      title: TEXT.title16,
      rows: FANCY_FONTS.map((font) => ({
        id:          `${p}enrich ${font.id}-${key}`,
        title:       `${font.emoji} ${font.label}`,
        // live preview of the style right in the row description
        description: toFancy(font.id, 'Hello').slice(0, 30),
      })),
    },
    {
      title: TEXT.title17,
      rows: [
        { id: `${p}enrich qnewsletter-${key}`, title: TEXT.title18, description: TEXT.rowDescription11 },
        { id: `${p}enrich qfollow-${key}`,     title: TEXT.title19, description: TEXT.rowDescription12 },
        { id: `${p}enrich qorder-${key}`,     title: TEXT.title20,      description: TEXT.rowDescription13 },
        { id: `${p}enrich qaudio-${key}`,     title: TEXT.title21, description: TEXT.rowDescription14 },
        { id: `${p}enrich qlocation-${key}`,   title: TEXT.title22, description: TEXT.rowDescription15 },
        { id: `${p}enrich qevent-${key}`,    title: TEXT.title23,       description: TEXT.rowDescription16 },
        { id: `${p}enrich qpoll-${key}`,     title: TEXT.title24,        description: TEXT.rowDescription17 },
        { id: `${p}enrich qstickerpack-${key}`, title: TEXT.title25, description: TEXT.rowDescription18 },
        { id: `${p}enrich qdocument-${key}`,  title: TEXT.title26,   description: TEXT.rowDescription19 },
        { id: `${p}enrich qimage-${key}`,     title: TEXT.title27,     description: TEXT.rowDescription20 },
        { id: `${p}enrich qgif-${key}`,       title: TEXT.title28,        description: TEXT.rowDescription21 },
        { id: `${p}enrich qproduct-${key}`,   title: TEXT.title29,    description: TEXT.rowDescription22 },
        { id: `${p}enrich qgroup-${key}`,     title: TEXT.title30, description: TEXT.rowDescription23 },
        { id: `${p}enrich qpayment-${key}`,   title: TEXT.title31,    description: TEXT.rowDescription24 },
      ],
    },
  ], [], { quoted: m });
}

/* ── Renderers ──────────────────────────────────────────────────────────── */
async function render(m, sock, style, text, key, p) {
  // Unicode font styles — plain text, no WA formatting marks needed
  const font = FANCY_FONTS.find((x) => x.id === style);
  if (font) return await m.reply(toFancy(style, text));

  // Cosmetic quote strips — body is the text, quote is the decoration
  const quoteBuilder = QUOTE_BUILDERS[style];
  if (quoteBuilder) return await m.reply(text, { quoted: quoteBuilder(text) });

  switch (style) {
    case 'bold':
      return await m.reply(`*${text}*`);

    case 'italic':
      return await m.reply(`_${text}_`);

    case 'mono':
      return await m.reply('```\n' + text + '\n```');

    case 'strike':
      return await m.reply(`~${text}~`);

    case 'contact': {
      // First phone-looking token in the text becomes the TEL; the rest is
      // the contact's display name. No number → the sender's own number.
      const phoneMatch = text.match(/\+?\d[\d\s-]{6,}\d/);
      const phone = (phoneMatch ? phoneMatch[0] : (m.sender || '').split('@')[0]).replace(/[\s-]/g, '');
      const name = (phoneMatch ? text.replace(phoneMatch[0], '') : text).trim().slice(0, 60) || TEXT.message4;
      const vcard = buildVcard(name, phone);
      await sock.sendMessage(m.from, {
        contacts: { displayName: name, contacts: [{ displayName: name, vcard }] },
      }, { quoted: m });
      return;
    }

    case 'code':
      return await richCodeCard(sock, m.from, {
        code: text,
        language: detectLanguage(text),
        caption: TEXT.caption,
        footer: fill(TEXT.footer2, { botName: brand.name }),
      }, { quoted: m });

    case 'table': {
      const rows = text
        .split(/\n|;\s*/)
        .map((line) => line.trim().split(/\s*[|,]\s*/).map((c) => c.trim()))
        .filter((r) => r.length && r.some(Boolean));
      if (!rows.length) return await m.reply.error(TEXT.failed);
      return await richTableCard(sock, m.from, {
        title: TEXT.title32,
        rows,
        footer: fill(TEXT.footer2, { botName: brand.name }),
      }, { quoted: m });
    }

    case 'copy':
      return await copyResultCard(sock, m.from, {
        text: TEXT.text2,
        copyLabel: TEXT.label,
        copyValue: text,
        footer: fill(TEXT.footer2, { botName: brand.name }),
      }, { quoted: m });

    case 'buttons':
      return await mixedCard(sock, m.from, {
        text,
        title: TEXT.title33,
        footer: fill(TEXT.footer2, { botName: brand.name }),
      }, [
        { kind: 'action', label: TEXT.label2, cmd: `${p}enrich redo-${key}` },
        { kind: 'copy',   label: TEXT.label,          value: text },
      ], { quoted: m });

    case 'quote': {
      // Send the text as a self-attributed contact-card quote: the vcard
      // waid is the sender's own number, so their avatar renders on the
      // strip — like their past self said it. Same proto shape the
      // aiQuoted strips use (proven on every device).
      const selfNum = (m.sender || '').split('@')[0];
      let name = selfNum;
      try { name = await getDisplayName(sock, m.sender); } catch { /* number fallback */ }
      name = String(name).slice(0, 60);
      return await m.reply(text, {
        quoted: {
          key: { participant: '0@s.whatsapp.net', remoteJid: 'status@broadcast' },
          message: {
            contactMessage: {
              displayName: `✨ ${name}`,
              vcard: buildVcard(name, selfNum),
            },
          },
        },
      });
    }

    default:
      return await m.reply.error(fill(TEXT.error, { style }));
  }
}
