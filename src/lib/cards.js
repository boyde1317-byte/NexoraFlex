// Card builders and senders.
import { ALPHA_FULLTEXT_HEADER_JPEG } from '../menu/alphaFulltextHeader.js';
import crypto from 'crypto';
import { generateWAMessageFromContent } from 'baileys';
import { baileysBridge } from '../core/baileysBridge.js';
import { capabilities } from '../core/capabilities.js';
import { buildFakeProductQuote } from './waUtils.js';
import { buildNavigationButton } from '../menu/buttonKit.js';
import { ASSET_URLS } from '../assets/assetUrls.js';
import brand from '../../config/brand.js';
import owner from '../../config/owner.js';
import { Button } from './moonsonKit.js';
import { brandVcard, buildBrandContactQuote } from './brand.js';
import { sendAIRichReply } from './aiRichReply.js';
import { richTableCard } from './interactiveKit.js';
import {
  sendGenAICard,
  buildUnifiedResponse,
  buildBotForwardedEnvelope,
  buttonSheetScreen,
  tabbedScreen,
  tab,
  section,
  primitives,
} from './genaiRich.js';


// --- infoCard ---

export async function sendInfoCard(
  sock,
  jid,
  {
    body,
    footer,
    title,
    subtitle,
    thumbnail,
    buttons,
    mentions = [],
    prefix = '.',
    productQuote = {},
  } = {},
  opts = {}
) {
  const quoteMessage = opts.quoted;
  const thumbUrl = thumbnail || ALPHA_FULLTEXT_HEADER_JPEG;
  const cardTitle = title || brand.name;

  // ── Download thumbnail buffer for product quote ────────────────────────
  let thumbBuf = null;
  try {
    if (Buffer.isBuffer(thumbUrl)) thumbBuf = thumbUrl;
    else { const res = await fetch(thumbUrl, { signal: AbortSignal.timeout(8000) }); if (res.ok) thumbBuf = Buffer.from(await res.arrayBuffer()); }
  } catch (_) {}

  // ── Build product quote (productMessage in reply bar) ──────────────────
  let contextInfo;
  try {
    const catalogQuote = buildFakeProductQuote({
      title:            productQuote.title || cardTitle,
      description:      productQuote.description || brand.description || `${brand.name} by ${brand.creator}`,
      currencyCode:     productQuote.currencyCode || 'USD',
      priceAmount1000:  productQuote.priceAmount1000 ?? 0,
      businessOwnerJid: productQuote.businessOwnerJid || '0@s.whatsapp.net',
      ...(thumbBuf ? { jpegThumbnail: thumbBuf } : {}),
      ...productQuote,
    });
    contextInfo = {
      stanzaId:      catalogQuote.key.id || 'info-card',
      participant:   catalogQuote.key.participant,
      remoteJid:     catalogQuote.key.remoteJid,
      quotedMessage: catalogQuote.message,
      mentionedJid:  mentions,
    };
  } catch (err) {
    console.warn('[infoCard] Product quote build failed:', err.message);
    contextInfo = { mentionedJid: mentions };
  }

  // ── Default buttons: quick-reply + navigation picker ───────────────────
  const effectiveButtons = buttons || [
    { displayText: '\u2630 Menu', id: `${prefix}menu`, type: 1 },
    buildNavigationButton(prefix),
  ];

  // ── Tier 1: sendButtonsCard ────────────────────────────────────────────
  if (capabilities.nativeFlow) {
    try {
      return await baileysBridge.sendButtonsCard(sock, jid, {
        body:      body,
        footer:    footer,
        title:     cardTitle,
        subtitle:  subtitle,
        thumbnail: thumbUrl,
        buttons:   effectiveButtons,
        contextInfo,
      }, { quoted: quoteMessage });
    } catch (err) {
      console.warn('[infoCard] Tier 1 (buttonKit) failed:', err.message);
    }
  }

  // ── Tier 2: nativeFlow fallback ─────────────────────────────────────────
  if (capabilities.nativeFlow) {
    try {
      return await baileysBridge.sendNativeFlow(sock, jid, {
        text:    `${body}\n\n${footer}`,
        footer:  `\u00A9 ${brand.name} by ${brand.creator}`,
        title:   cardTitle,
        image:   { url: thumbUrl },
        buttons: effectiveButtons.map(b => ({
          text: b.displayText || b.text || 'Button',
          id:   b.id || `${prefix}menu`,
        })),
      }, { quoted: quoteMessage });
    } catch (err) {
      console.warn('[infoCard] Tier 2 (nativeFlow) failed:', err.message);
    }
  }

  // ── Tier 3: plain text fallback ─────────────────────────────────────────
  return await sock.sendMessage(jid, {
    text:     `*${cardTitle}*\n\n${body}\n\n${footer}`,
    mentions: mentions,
  }, { quoted: quoteMessage });
}


// --- galleryCard ---

export const GALLERY_LIMITS = {
  images: 20,
  candidates: 30,
  bytes: 500 * 1024,
  fetchTimeoutMs: 12000,
};

const UA =
  'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

export async function fetchAsDataUri(url, opts = {}) {
  const { fetchImpl = globalThis.fetch, timeoutMs = GALLERY_LIMITS.fetchTimeoutMs } = opts;
  const res = await fetchImpl(url, {
    headers: { 'User-Agent': UA, Accept: 'image/*' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`image ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const mime = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
  return { uri: `data:${mime};base64,${buf.toString('base64')}`, size: buf.length, mime };
}

export async function collectGalleryDataUris(urls = [], opts = {}) {
  const limits = { ...GALLERY_LIMITS, ...(opts.limits || {}) };
  const candidates = urls.slice(0, Math.min(limits.candidates, urls.length));
  const settled = await Promise.allSettled(
    candidates.map((url) => fetchAsDataUri(url, { fetchImpl: opts.fetchImpl }))
  );

  const out = [];
  let total = 0;
  settled.forEach((result, i) => {
    if (result.status !== 'fulfilled') return;
    if (out.length >= limits.images) return;
    const { uri, size } = result.value;
    if (total + size > limits.bytes) return;
    total += size;
    out.push({ uri, size, source: candidates[i] });
  });
  return out;
}

export function buildGalleryHtml({ title = 'Gallery', hint = '', items = [] } = {}) {
  const list = JSON.stringify(items.map((i) => ({ img: i.uri, title: i.title || '' })))
    .replace(/</g, '\\u003c')
    .replace(/\u2028|\u2029/g, '');
  return `<style>
*{box-sizing:border-box}body{margin:0;background:transparent;font-family:system-ui,Arial,sans-serif;color:#fff}
.wrap{width:100%;max-width:620px;margin:auto;padding:12px}
.card{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:18px;overflow:hidden}
.head{padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.1)}
.head small{display:block;font-size:10px;letter-spacing:2px;color:#888;text-transform:uppercase}
.head b{font-size:17px}
.stage{position:relative;background:#000;aspect-ratio:1/1}
.stage img{width:100%;height:100%;display:block;object-fit:contain;background:#000}
.nav{position:absolute;top:50%;transform:translateY(-50%);width:36px;height:36px;border-radius:18px;border:1px solid rgba(255,255,255,.25);background:rgba(20,20,20,.55);color:#fff;font-size:18px;display:flex;align-items:center;justify-content:center;cursor:pointer}
.nav.prev{left:10px}.nav.next{right:10px}
.bottom{padding:10px 16px;display:flex;justify-content:space-between;gap:10px}
.counter{font-size:12px;color:#999}.hint{font-size:12px;color:#00a884;text-align:right}
</style>
<div class="wrap"><div class="card">
<div class="head"><small>Gallery</small><b>${escapeHtml(title)}</b></div>
<div class="stage"><img id="img" alt=""><div class="nav prev" id="prev">&lsaquo;</div><div class="nav next" id="next">&rsaquo;</div></div>
<div class="bottom"><span class="counter" id="counter"></span><span class="hint">${escapeHtml(hint)}</span></div>
</div></div>
<script>
var items=${list};var idx=0;var img=document.getElementById('img');var counter=document.getElementById('counter');
function render(){if(!items.length)return;img.src=items[idx].img;counter.textContent=(idx+1)+' / '+items.length;}
document.getElementById('prev').addEventListener('click',function(){idx=(idx-1+items.length)%items.length;render();});
document.getElementById('next').addEventListener('click',function(){idx=(idx+1)%items.length;render();});
render();
</script>`;
}

export function buildGalleryMessage({ title = 'Gallery', hint = '', sources = [], items = [] } = {}) {
  const sections = [];
  if (sources.length) {
    sections.push({
      view_model: {
        primitive: {
          sources: sources.slice(0, 12).map((s, i) => ({
            source_type: 'THIRD_PARTY',
            source_display_name: String(s.name || `${i + 1}`).slice(0, 90),
            source_subtitle: String(s.subtitle || '').slice(0, 90),
            source_url: s.url,
            favicon: { url: s.favicon || '', mime_type: 'image/jpeg', width: 16, height: 16 },
          })),
          __typename: 'GenAISearchResultPrimitive',
        },
        __typename: 'GenAISingleLayoutViewModel',
      },
    });
  }
  sections.push({
    view_model: {
      primitive: {
        payload: buildGalleryHtml({ title, hint, items }),
        url: 'https://nexora.dev',
        trusted_sources: ['nexora.dev'],
        __typename: 'GenAIaeacdsnwHtmlPrimitive',
      },
      __typename: 'GenAISingleLayoutViewModel',
    },
  });

  return {
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      messageSecret: crypto.randomBytes(32),
      botMetadata: { messageDisclaimerText: title, richResponseSourcesMetadata: { sources: [] } },
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          submessages: [{ messageType: 2, messageText: '[ CANNOT_LOAD_HTML ]' }],
          unifiedResponse: {
            data: Buffer.from(
              JSON.stringify({ response_id: crypto.randomUUID(), sections }),
              'utf8'
            ).toString('base64'),
          },
        },
      },
    },
  };
}

export async function sendGalleryCard(sock, jid, input = {}, opts = {}) {
  const items = input.items?.length
    ? input.items
    : await collectGalleryDataUris(input.urls || [], { fetchImpl: opts.fetchImpl });
  if (!items.length) return null;

  const content = buildGalleryMessage({ title: input.title, hint: input.hint, sources: input.sources, items });
  const generated = generateWAMessageFromContent(
    jid,
    content,
    { userJid: sock.user?.id, quoted: opts.quoted }
  );
  await sock.relayMessage(jid, generated.message, { messageId: generated.key.id });
  return generated;
}


// --- startCard ---

function resolveNumber(sock, phone) {
  const explicit = (phone || '').replace(/[^0-9]/g, '');
  if (explicit && !/^0+$/.test(explicit)) return explicit;
  const session = (sock?.user?.id || '').split(':')[0].split('@')[0].replace(/\D/g, '');
  if (session) return session;
  const cfg = (owner.ownerNumber || '').replace(/[^0-9]/g, '');
  return /^0+$/.test(cfg) ? '' : cfg;
}

export async function sendStartCard(sock, jid, {
  body,
  footer,
  title,
  label = '💬 Start chatting',
  kind = 'cta_url',
  phone,
  url,
  image = ASSET_URLS.menuBanner,
  replyId = 'start',
  quoted,
} = {}) {
  const number = resolveNumber(sock, phone);
  const name = brand.display?.name || brand.name;
  const target = url || (number ? `https://wa.me/${number}` : '');

  if (kind === 'legacy') {
    const { baileysBridge } = await import('../core/baileysBridge.js');
    return baileysBridge.sendButtonsCard(sock, jid, {
      body: body || `» *${name}*\n  › Nice to meet you.`,
      footer: footer || `© ${name}`,
      title: title || name,
      subtitle: brand.display?.tagline || brand.tagline,
      buttons: [{ displayText: label, id: 'start', type: 1 }],
      thumbnail: image,
    }, quoted ? { quoted } : {});
  }

  const card = new Button(sock)
    .setTitle(title || name)
    .setBody(body || `» *${name}*\n  › Nice to meet you.`)
    .setFooter(footer || `© ${name}`);

  if (image) card.setImage(image);

  if (kind === 'quick_reply') {
    card.addButton('quick_reply', { display_text: label, id: replyId });
  } else {
    if (!target) throw new Error('startCard: no number or url for the CTA');
    card.addButton('cta_url', {
      display_text: label,
      url: target,
      merchant_url: target,
      webview_interaction: false,
    });
  }

  return card.send(jid, quoted ? { quoted } : {});
}

export async function sendStartContact(sock, jid, {
  displayName,
  phone,
  quoted,
} = {}) {
  const number = resolveNumber(sock, phone);
  const name = displayName || brand.display?.name || brand.name;
  const vcard = brandVcard({ botName: name, phone: number });
  return sock.sendMessage(jid, {
    contacts: {
      displayName: name,
      contacts: [{ vcard }],
    },
  }, quoted ? { quoted } : {});
}


// --- brandSheet ---

export const CTA_PRESETS = {
  brand: {
    display_text: '📊 View Brand Details',
    sheetType: 'Brand Information',
    addToCalendar: 'BRAND',
    viewOnMaps: 'View Website',
    manage: '📱 Contact',
    manageUnsupported: 'Brand Info',
    readMore: 'View Details',
  },
  credits: {
    display_text: '📊 View Credits',
    sheetType: 'Credits',
    addToCalendar: 'CREDITS',
    viewOnMaps: 'View Source',
    manage: '📱 Contact Dev',
    manageUnsupported: 'Credits',
    readMore: 'View Details',
  },
  info: {
    display_text: '📊 View Details',
    sheetType: 'Information',
    addToCalendar: 'INFO',
    viewOnMaps: 'Open Link',
    manage: '📱 Contact',
    manageUnsupported: 'Info',
    readMore: 'View Details',
  },
};

export function renderSections(sections = []) {
  return sections
    .filter((s) => s && (s.heading || s.lines?.length))
    .map((s) => {
      const head = s.heading ? `» *${s.heading}*` : '';
      const lines = (s.lines || [])
        .filter((l) => l != null && l !== '')
        .map((l) => `  › ${l}`)
        .join('\n');
      return [head, lines].filter(Boolean).join('\n');
    })
    .join('\n\n');
}

export async function sendBrandSheet(sock, jid, {
  title,
  body,
  footer,
  description,
  sections,
  cta = 'brand',
  websiteUrl,
  phone,
  quoted,
  greenBubble = false,
  startChat = false,
} = {}) {
  const botName = brand.name;
  const d = brand.display || {};
  const displayName = d.name || botName;
  // The bot's own JID is the reliable number: config's PAIRING_PHONE /
  // OWNER_NUMBERS are often unset in production, which used to ship a sheet
  // whose Contact CTA pointed at wa.me/000000000000.
  const sessionNumber = (sock?.user?.id || '').split(':')[0].split('@')[0].replace(/\D/g, '');
  const configNumber = (owner.ownerNumber || '').replace(/[^0-9]/g, '');
  const usableConfig = configNumber && !/^0+$/.test(configNumber) ? configNumber : '';
  const explicit = (phone || '').replace(/[^0-9]/g, '');
  const numbers = (explicit && !/^0+$/.test(explicit) ? explicit : '') || sessionNumber || usableConfig;
  const contactLink = brand.contact?.link || `https://wa.me/${numbers}`;
  const siteUrl = websiteUrl
    || process.env.BRAND_WEBSITE
    || contactLink;

  const preset = typeof cta === 'string' ? (CTA_PRESETS[cta] || CTA_PRESETS.brand) : cta;
  const sheetDescription = description || renderSections(sections);
  const contactQuote = greenBubble ? buildBrandContactQuote({ botName }) : null;

  const card = new Button(sock)
    .setTitle(`🖥️ ${title || displayName}`)
    .setBody(body || renderSections(sections))
    .setFooter(footer || d.copyright || brand.copyright || `© ${displayName}`);

  if (contactQuote) {
    card.setContextInfo({
      mentionedJid: [],
      stanzaId: contactQuote.key.id,
      participant: contactQuote.key.participant,
      remoteJid: contactQuote.key.remoteJid,
      quotedMessage: contactQuote.message,
    });
  }

  card.addButton('booking_confirmation', {
    start_datetime: new Date().toISOString(),
    end_datetime: new Date(Date.now() + 600000).toISOString(),
    location: botName,
    booking_url: siteUrl,
    phone_number: numbers,
    booking_management_url: contactLink,
    description: sheetDescription,
    email: '',
    display_text: preset.display_text,
    display_content: {
      display_language: 'en',
      display_meeting_type: preset.sheetType,
      display_bottom_sheet_header: `📋 ${title || displayName}`,
      display_add_to_calendar_cta_text: preset.addToCalendar,
      display_view_on_maps_cta_text: preset.viewOnMaps,
      display_manage_booking_cta_text: preset.manage,
      display_manage_booking_not_supported_text: preset.manageUnsupported,
      display_read_more: preset.readMore,
    },
  });

  // The "Start chatting" pill zapo-js shows: a native-flow cta_url that opens
  // a DM with the bot. `open_chat` renders inert on real devices (see the
  // interactiveKit device audit), cta_url is the proven type.
  if (startChat && numbers) {
    const sc = typeof startChat === 'object' ? startChat : {};
    const prefill = sc.text ? `?text=${encodeURIComponent(sc.text)}` : '';
    card.addButton('cta_url', {
      display_text: sc.label || '💬 Start chatting',
      url: `https://wa.me/${numbers}${prefill}`,
      webview_interaction: false,
    });
  }

  // In-app webview of the brand site: a real website opens inside WhatsApp
  // instead of handing the visitor off to the system browser. Skipped for
  // wa.me / chat.whatsapp.com targets (siteUrl falls back to the contact link
  // when no website is configured) — those are not webview material.
  const isRealWebsite = /^https?:\/\//i.test(siteUrl) && !/(?:wa\.me|whatsapp\.com)/i.test(siteUrl);
  if (isRealWebsite) {
    card.addButton('open_webview', {
      title: `🌐 ${title || displayName}`,
      link: { in_app_webview: true, url: siteUrl },
    });
  }

  await card.send(jid, quoted ? { quoted } : {});
  return true;
}


// --- socketCards ---

const escapeCell = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

export async function sendSocketResult(sock, jid, m, { title, text, rows = [], code, footer = 'NEXORA', tips = [], suggest = [], buttons = [] }) {
  const lines = [`*${title}*`];
  if (text) lines.push('', text);
  if (rows.length) {
    lines.push('', '| Field | Value |', '| --- | --- |', ...rows.map(([k, v]) => `| ${escapeCell(k)} | ${escapeCell(v)} |`));
  }
  if (code) lines.push('', '```', code, '```');
  const markdown = lines.join('\n');
  const richSent = await sendAIRichReply(sock, jid, m, { markdown, tips, suggest, footer });
  if (richSent) return true;
  if (rows.length) {
    await richTableCard(sock, jid, { title, headers: ['Field', 'Value'], rows, footer, buttons }, { quoted: m });
  } else {
    await m.reply(markdown);
  }
  return true;
}

export async function sendUsernameTakenCard(sock, jid, m, prefix, username, result, action = 'checkusername') {
  const rows = [
    ['Username', `@${username}`],
    ['Status', '❌ Taken'],
  ];
  if (result?.rejectionReasons?.length) rows.push(['Reason', result.rejectionReasons.join(', ')]);
  const suggestions = (result?.suggestions || []).slice(0, 5);
  for (const suggestion of suggestions) rows.push(['Suggestion', `@${suggestion}`]);
  return await sendSocketResult(sock, jid, m, {
    title: '🔎 USERNAME CHECK',
    rows,
    suggest: suggestions.slice(0, 3).map(s => `${prefix || '.'}${action} ${s}`),
  });
}


// --- htmlCard ---

export const HTML_CARD_TYPENAME = 'GenAIaeacdsnwHtmlPrimitive';

export const MAX_CARD_BYTES = 96 * 1024;

export const DEFAULT_SOURCE = 'nexora.dev';

const bytes = (s) => Buffer.byteLength(String(s ?? ''), 'utf8');

function assertHtml(html, label = 'html') {
  if (typeof html !== 'string' || !html.trim()) {
    throw new TypeError(`${label} must be a non-empty HTML string`);
  }
  const size = bytes(html);
  if (size > MAX_CARD_BYTES) {
    throw new RangeError(`${label} is ${Math.round(size / 1024)} KB, over the ${MAX_CARD_BYTES / 1024} KB card limit`);
  }
  return html;
}

export function htmlShell({
  eyebrow = '',
  title = '',
  lead = '',
  body = '',
  brand = 'nexora',
  mark = '◈',
  live = '',
  liveTone = 'ok',
  footerLeft = '',
  footerRight = '',
  footerHref = '',
  minHeight = 640,
  font = 13,
} = {}) {
  const tone = {
    ok: ['rgba(52,211,153,.26)', '#6ee7b7', 'rgba(52,211,153,.07)', '#34d399'],
    warn: ['rgba(245,176,76,.3)', '#f5b04c', 'rgba(245,176,76,.08)', '#f5b04c'],
    bad: ['rgba(248,113,113,.3)', '#fca5a5', 'rgba(248,113,113,.08)', '#f87171'],
  }[liveTone] || ['rgba(52,211,153,.26)', '#6ee7b7', 'rgba(52,211,153,.07)', '#34d399'];

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
*{box-sizing:border-box}body{margin:0;background:#08090b;color:#eef1f0;font:${font}px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.screen{position:relative;max-width:640px;min-height:${minHeight}px;margin:auto;padding:22px 18px 18px;overflow:hidden;background:radial-gradient(ellipse at 82% 0%,rgba(52,211,153,.16),transparent 42%),radial-gradient(ellipse at 8% 82%,rgba(245,176,76,.07),transparent 40%),#08090b}
.grid{position:absolute;inset:0;pointer-events:none;opacity:.22;background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);background-size:36px 36px;mask-image:linear-gradient(to bottom,black,transparent 92%)}
.content{position:relative;z-index:1}
.top{display:flex;align-items:center;justify-content:space-between;margin-bottom:26px}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;letter-spacing:.2px}
.mark{width:34px;height:34px;display:grid;place-items:center;border:1px solid rgba(52,211,153,.4);border-radius:11px;color:#34d399;background:rgba(52,211,153,.08);font-size:17px}
.live{display:flex;align-items:center;gap:7px;padding:5px 11px;border:1px solid ${tone[0]};border-radius:99px;color:${tone[1]};background:${tone[2]};font-size:10px;font-weight:800}
.dot{width:7px;height:7px;border-radius:50%;background:${tone[3]};box-shadow:0 0 10px ${tone[3]}}
.eyebrow{color:#6ee7b7;font:10px/1.4 ui-monospace,monospace;letter-spacing:1.8px;text-transform:uppercase}
h1{margin:6px 0 14px;font-size:30px;line-height:1.05;letter-spacing:-1px}
.lead{margin:0 0 16px;color:#a7b0ac;font-size:12.5px;line-height:1.6}
.lead em{font-style:normal;color:#34d399}
.panel{padding:15px;border:1px solid rgba(255,255,255,.09);border-radius:15px;background:linear-gradient(145deg,rgba(20,24,27,.96),rgba(12,14,16,.96));box-shadow:0 12px 30px rgba(0,0,0,.24)}
.panel+.panel{margin-top:10px}
.panel h2{margin:0 0 9px;font-size:14px}
.row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.05);font-size:12px}
.row:last-child{border-bottom:0}
.row span{color:#89938e}
.row b{color:#eef1f0;font-weight:800;text-align:right}
.cat{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.05)}
.cat:last-child{border-bottom:0}
.cat .ico{width:26px;height:26px;display:grid;place-items:center;border-radius:9px;background:rgba(52,211,153,.08);border:1px solid rgba(52,211,153,.18);font-size:13px;flex:none}
.cat .meta{flex:1;min-width:0}
.cat .name{font-weight:800;font-size:12px}
.cat .sub{color:#7d8984;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cat .n{color:#6ee7b7;font:11px ui-monospace,monospace;font-weight:800;flex:none}
.barRow{display:flex;justify-content:space-between;margin:14px 0 5px;font-size:11px;font-weight:800;color:#d1d8d4}
.bar{height:7px;border-radius:20px;background:rgba(255,255,255,.08);overflow:hidden}
.fill{height:100%;border-radius:20px;background:linear-gradient(90deg,#34d399,#6ee7b7);box-shadow:0 0 12px rgba(52,211,153,.5)}
.chips{display:flex;flex-wrap:wrap;gap:7px;margin:14px 0 0}
.chip{padding:6px 9px;border:1px solid rgba(255,255,255,.1);border-radius:8px;color:#d1d8d4;background:rgba(255,255,255,.035);font-size:10px}
.chip b{color:#6ee7b7}
.footer{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:20px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08);color:#7d8984;font-size:10px}
.link{color:#34d399;text-decoration:none;font-weight:700}
</style></head><body><main class="screen"><div class="grid"></div><div class="content"><header class="top"><div class="brand"><span class="mark">${mark}</span><span>${brand}</span></div>${live ? `<span class="live"><span class="dot"></span>${live}</span>` : ''}</header>${eyebrow ? `<div class="eyebrow">${eyebrow}</div>` : ''}${title ? `<h1>${title}</h1>` : ''}${lead ? `<p class="lead">${lead}</p>` : ''}${body}<footer class="footer"><span>${footerLeft}</span>${footerRight ? (footerHref ? `<a class="link" href="${footerHref}" target="_blank" rel="noopener">${footerRight}</a>` : `<span>${footerRight}</span>`) : ''}</footer></div></main></body></html>`;
}

export function htmlTab({ id, header, html, url = `https://${DEFAULT_SOURCE}`, trustedSources = [DEFAULT_SOURCE] }) {
  return tab({
    id,
    header,
    sections: [htmlSection(html, { url, trustedSources })],
  });
}

export function htmlSection(html, { url = `https://${DEFAULT_SOURCE}`, trustedSources = [DEFAULT_SOURCE] } = {}) {
  assertHtml(html);
  return section(primitives.html({ payload: html, url, trustedSources }));
}

export function buildHtmlCard({
  html,
  tabs,
  screens,
  sections,
  title,
  screenTitle,
  url,
  trustedSources,
  fallbackText,
  responseId,
  dataEncoding,
  lead,
} = {}) {
  const modes = [html, tabs, screens, sections].filter((v) => v != null).length;
  if (modes !== 1) {
    throw new TypeError('pass exactly one of html, tabs, screens or sections');
  }

  // `lead` is the one-line markdown strip .alpha puts above its sheet. It is
  // also what the bubble shows before the webview paints.
  let resolvedSections = sections || (lead ? [section(primitives.markdown(lead))] : []);
  let resolvedScreens = screens || [];

  if (html != null) {
    resolvedSections = [htmlSection(html, { url, trustedSources })];
  } else if (tabs != null) {
    if (!Array.isArray(tabs) || !tabs.length) throw new TypeError('tabs must be a non-empty array');
    resolvedScreens = [
      buttonSheetScreen({
        title: screenTitle || title || 'Details',
        tabs: tabs.map((t, i) =>
          t?.sections ? tab(t) : htmlTab({ id: t?.id || `tab_${i}`, header: t?.header || `Tab ${i + 1}`, html: assertHtml(t?.html, `tabs[${i}].html`), url, trustedSources })
        ),
      }),
    ];
  }

  const unified = buildUnifiedResponse({ responseId, sections: resolvedSections, screens: resolvedScreens });
  const envelope = buildBotForwardedEnvelope({ unified, dataEncoding });

  return {
    envelope,
    unified,
    sections: resolvedSections,
    screens: resolvedScreens,
    responseId: unified.response_id,
    fallbackText,
  };
}

export async function sendHtmlCard(sock, jid, spec = {}, options = {}) {
  const { fallbackText, dataEncoding, submessages, ...rest } = spec;

  if (process.env.NEXORA_RICH_RESPONSE === '0') {
    const text = fallbackText || 'Rich content is disabled on this deployment.';
    await sock.sendMessage(jid, { text }, options.quoted ? { quoted: options.quoted } : {});
    return { ok: true, plain: true, responseId: null };
  }

  // fallbackText was lifted out of `rest` above, so it has to be handed back in
  // or genaiRich's own text fallback (and the in-bubble submessage) goes empty.
  const { sections, screens, responseId, fallbackText: fallback } = buildHtmlCard({ ...rest, fallbackText });
  // dataEncoding stays at genaiRich's default (raw), the shape .alpha renders.
  const result = await sendGenAICard(
    sock,
    jid,
    {
      sections,
      screens,
      fallbackText: fallback,
      responseId,
      ...(dataEncoding ? { dataEncoding } : {}),
      // Opt-in: put the fallback text inside the bubble so a client that
      // cannot paint the card still shows something readable.
      ...(submessages && fallback ? { submessages: [{ messageType: 2, messageText: fallback }] } : {}),
    },
    options
  );
  return { ...result, responseId: result.responseId || responseId };
}

export { tabbedScreen };
