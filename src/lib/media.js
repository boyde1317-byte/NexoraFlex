import crypto from 'crypto';
import { createCanvas } from '@napi-rs/canvas';
import sharp from 'sharp';
import { config } from '../../config/index.js';
import { strings, fill } from '../../config/strings.js';
import { db } from '../database/db.js';
import { aiAssetGenerator } from '../assets/aiAssetGenerator.js';
import { assetValidator } from '../assets/assetValidator.js';
import { getSetting, setSetting } from './settingsService.js';
import {
  instagramDownload,
  tiktokDownload,
  facebookDownload,
  twitterDownload,
  sniffIsVideo,
} from './downloader.js';
import { startDeadline } from './text.js';

// --- imageDelivery ---

export const PLAIN = 'plain';
export const RICH = 'rich';

const SETTING_KEY = 'images.plainDelivery';

export function getImageDeliveryMode() {
  const value = getSetting(SETTING_KEY, { db, config });
  // Undefined means "never set" — plain is the default, so an unset value is ON.
  return value === undefined ? PLAIN : (value === false ? RICH : PLAIN);
}

export function setImageDeliveryMode(enabled) {
  const res = setSetting(SETTING_KEY, !!enabled, { db, config });
  if (!res.ok) return res;
  return { ok: true, value: res.value === false ? RICH : PLAIN };
}

export function isPlainImageDelivery() {
  return getImageDeliveryMode() === PLAIN;
}

async function uploadForRichCard(sock, buffer) {
  if (!sock?.waUploadToServer || !Buffer.isBuffer(buffer) || !buffer.length) return null;
  try {
    const fileEncSha256B64 = crypto.createHash('sha256').update(buffer).digest('base64');
    const up = await sock.waUploadToServer(buffer, {
      mediaType: 'image',
      fileEncSha256B64,
      timeoutMs: 15000,
    });
    return up?.mediaUrl || up?.url || (up?.directPath ? 'https://mmg.whatsapp.net' + up.directPath : null);
  } catch (err) {
    console.warn('[imageDelivery] rich upload failed:', err?.message || err);
    return null;
  }
}

export async function sendGeneratedImage(sock, m, { image, caption = '', sendOptions = {} } = {}) {
  const jid = m?.from;
  const plainPayload = { image, caption };

  if (isPlainImageDelivery()) {
    return sock.sendMessage(jid, plainPayload, sendOptions);
  }

  const url = Buffer.isBuffer(image) ? await uploadForRichCard(sock, image) : (image?.url || image);
  if (!url) {
    return sock.sendMessage(jid, plainPayload, sendOptions);
  }

  try {
    return await sock.sendMessage(jid, {
      richResponse: [{ inlineImage: url, imageText: caption }],
    }, sendOptions);
  } catch (err) {
    console.warn('[imageDelivery] rich card failed, sending plain photo:', err?.message || err);
    return sock.sendMessage(jid, plainPayload, sendOptions);
  }
}

// --- logoMaker ---

// Edit text here
const TEXT = {
  needText: 'Enter a name or text. Example: `.logo NEXORA`',
  tooLong: 'Keep it under {max} characters. Logos need short text.',
  badChars: 'Only letters, numbers and spaces please.',
  rendering: 'Making your {style} logo...',
  caption: '{emoji} *{style} Logo* — "{text}"\n_Style: {styleId} • try `{prefix}logo styles` for more_',
  failed: 'Logo generation failed: {error}',
};

export const STYLES = {
  minimalist: {
    label: 'Minimalist',
    emoji: '⬜',
    hint: 'clean vector wordmark, lots of whitespace',
    prompt: (t) => `A minimalist professional logo for the brand "${t}". Flat vector design, single bold geometric mark paired with a clean modern sans-serif wordmark reading "${t}", generous negative space, one accent color on white background, crisp edges, no photo textures, no watermark. Centered composition.`,
  },
  neon: {
    label: 'Neon',
    emoji: '💡',
    hint: 'glowing neon sign on dark brick',
    prompt: (t) => `A glowing neon sign logo with the text "${t}". The words "${t}" written in bright glowing neon tube lettering, electric blue and pink glow, dark brick wall background, soft light bloom, cinematic night photo look, the text is perfectly legible and centered.`,
  },
  gaming: {
    label: 'Gaming',
    emoji: '🎮',
    hint: 'esports emblem, bold aggressive type',
    prompt: (t) => `An esports gaming team logo emblem for "${t}". Bold aggressive stylized lettering of "${t}", fierce mascot accents, sharp angular shield or badge shape, high-contrast color scheme (dark base with electric accent), modern competitive gaming aesthetic, clean vector style, centered on a dark background.`,
  },
  fire: {
    label: 'Fire',
    emoji: '🔥',
    hint: 'blazing flame text',
    prompt: (t) => `A dramatic fire logo with the text "${t}". The words "${t}" in bold thick lettering engulfed in realistic orange and red flames with glowing embers and sparks, dark smoky background, the text remains perfectly legible and centered.`,
  },
  glass: {
    label: 'Glass',
    emoji: '🔷',
    hint: 'frosted glassmorphism badge',
    prompt: (t) => `A modern glassmorphism tech logo for "${t}". The wordmark "${t}" inside a frosted translucent glass badge, soft gradient purple-blue background, subtle light refractions and glossy edges, premium futuristic SaaS aesthetic, the text is crisp and centered.`,
  },
  metallic: {
    label: '3D Metallic',
    emoji: '🪙',
    hint: 'chrome 3D letters, studio light',
    prompt: (t) => `A premium 3D metallic logo with the text "${t}". Extruded chrome and gold 3D letters spelling "${t}", reflective brushed metal surface, studio lighting with soft reflections, dark elegant background, luxury brand feel, the text is perfectly legible and centered.`,
  },
  mascot: {
    label: 'Wolf Mascot',
    emoji: '🐺',
    hint: 'fierce mascot badge with the name',
    prompt: (t) => `A fierce wolf mascot logo badge for the brand "${t}". Detailed illustrated wolf head facing forward, sharp lines, esports badge composition, the name "${t}" in bold matching lettering under the mascot, dark background with a strong accent color, vector illustration style, centered.`,
  },
  retro: {
    label: 'Retro',
    emoji: '📻',
    hint: 'vintage 70s badge & typography',
    prompt: (t) => `A retro vintage logo badge for "${t}". 1970s style rounded typography spelling "${t}", warm earthy color palette (mustard, rust, cream), sunburst or arc badge elements, subtle aged paper texture, the text is perfectly legible and centered.`,
  },
};

const MAX_LEN = 30;

export function validateLogoText(raw) {
  const text = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!text) return { ok: false, error: TEXT.needText };
  if (text.length > MAX_LEN) return { ok: false, error: fill(TEXT.tooLong, { max: MAX_LEN }) };
  if (/[<>{}\\|`]/.test(text)) return { ok: false, error: TEXT.badChars };
  return { ok: true, text };
}

export async function sendLogo({ m, sock, styleId, text, prefix }) {
  const style = STYLES[styleId];
  const check = validateLogoText(text);
  if (!check.ok) { await m.reply.warn(check.error); return false; }
  if (!aiAssetGenerator.isEnabled()) {
    await m.reply.error(strings.common.notConfigured);
    return false;
  }

  await m.reply.loading(fill(TEXT.rendering, { style: style.label.toLowerCase() }));
  try {
    const buffer = await aiAssetGenerator.generateImage(style.prompt(check.text), '1:1');
    const optimized = assetValidator.optimize(buffer);
    await m.react('✨');
    await sendGeneratedImage(sock, m, {
      image: optimized,
      caption: fill(TEXT.caption, { emoji: style.emoji, style: style.label, text: check.text, styleId, prefix: prefix || '.' }),
      sendOptions: { quoted: m },
    });
    return true;
  } catch (err) {
    await m.reply.error(fill(TEXT.failed, { error: err.message }));
    return false;
  }
}

// --- bratCanvas ---

export const MAX_TEXT = 200;

const SIZE = 1000;
const SAFE_RATIO = 0.88;
const MAX_FONT = 170;
const MIN_FONT = 26;
const FONT_STEP = 2;
const FONT_STACK = '"Nimbus Sans", "Helvetica Neue", Arial, sans-serif';

export function wrapBratLines(ctx, text, maxWidth) {
  const lines = [];

  for (const paragraph of String(text).split('\n')) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;

    let line = '';

    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;

      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate;
        continue;
      }

      if (line) lines.push(line);

      // A word that cannot fit on its own line gets chopped.
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = '';

        for (const char of word) {
          if (ctx.measureText(chunk + char).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = char;
          } else {
            chunk += char;
          }
        }

        line = chunk;
      } else {
        line = word;
      }
    }

    if (line) lines.push(line);
  }

  return lines;
}

export function renderBrat(text, { size = SIZE, blur = 1 } = {}) {
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim();

  if (!raw) {
    throw new Error('Nothing to render');
  }

  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const safeWidth = size * SAFE_RATIO;
  const safeHeight = size * SAFE_RATIO;

  let fontSize = MAX_FONT;
  let lines = [];

  while (fontSize >= MIN_FONT) {
    ctx.font = `500 ${fontSize}px ${FONT_STACK}`;
    lines = wrapBratLines(ctx, raw, safeWidth);

    const lineHeight = fontSize * 0.98;
    const fitsWidth = lines.every((line) => ctx.measureText(line).width <= safeWidth);
    const fitsHeight = lines.length * lineHeight <= safeHeight;

    if (lines.length && fitsWidth && fitsHeight) break;
    fontSize -= FONT_STEP;
  }

  const lineHeight = fontSize * 0.98;
  const blockHeight = lines.length * lineHeight;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `500 ${fontSize}px ${FONT_STACK}`;
  // Slight negative tracking is what makes it read as cover art rather than
  // a paragraph of body copy.
  ctx.letterSpacing = `${Math.round(fontSize * -0.02)}px`;
  ctx.filter = `blur(${blur}px)`;

  const startY = size / 2 - blockHeight / 2 + lineHeight / 2;

  lines.forEach((line, index) => {
    ctx.fillText(line, size / 2, startY + index * lineHeight);
  });

  ctx.filter = 'none';

  return {
    buffer: canvas.toBuffer('image/png'),
    width: size,
    height: size,
    fontSize,
    lines,
  };
}

// --- nowPlayingArt ---

const XML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => XML_ESCAPES[c]);

function hueOf(text) {
  let h = 0;
  for (const ch of String(text || 'nexora')) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}

function wrapLines(text, maxChars, maxLines) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = word.length > maxChars ? word.slice(0, maxChars) : word;
    if (lines.length === maxLines) break;
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (!lines.length) lines.push('');
  if (lines.length === maxLines) {
    const used = lines.join(' ').length;
    if (used < String(text || '').trim().length) {
      const last = lines[maxLines - 1];
      lines[maxLines - 1] = `${last.slice(0, Math.max(1, maxChars - 1))}…`;
    }
  }
  return lines;
}

function coverSVG({ title, artist, label, brandName }) {
  const hue = hueOf(title);
  const accent = `hsl(${hue} 78% 62%)`;
  const accentDim = `hsl(${(hue + 40) % 360} 70% 48%)`;
  const lines = wrapLines(title, 15, 3);
  const titleSize = lines.length >= 3 ? 46 : lines.length === 2 ? 54 : 60;
  const startY = 330 - (lines.length - 1) * (titleSize * 0.56);

  const titleTspans = lines
    .map((line, i) => `<tspan x="56" y="${Math.round(startY + i * titleSize * 1.12)}">${esc(line)}</tspan>`)
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0a0a10"/>
      <stop offset="0.55" stop-color="hsl(${hue} 42% 13%)"/>
      <stop offset="1" stop-color="#08080c"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.78" cy="0.14" r="0.62">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.5"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="0.1" cy="0.92" r="0.55">
      <stop offset="0" stop-color="${accentDim}" stop-opacity="0.34"/>
      <stop offset="1" stop-color="${accentDim}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="640" height="640" fill="url(#bg)"/>
  <rect width="640" height="640" fill="url(#glow)"/>
  <rect width="640" height="640" fill="url(#glow2)"/>
  <circle cx="470" cy="150" r="132" fill="none" stroke="${accent}" stroke-opacity="0.34" stroke-width="1.5"/>
  <circle cx="470" cy="150" r="86" fill="none" stroke="${accent}" stroke-opacity="0.2" stroke-width="1.5"/>
  <circle cx="470" cy="150" r="16" fill="${accent}" fill-opacity="0.9"/>
  <rect x="56" y="56" width="34" height="3" rx="1.5" fill="${accent}"/>
  <text x="56" y="112" font-family="DejaVu Sans, Noto Sans, Helvetica, sans-serif" font-size="17" font-weight="700" letter-spacing="4.5" fill="${accent}">${esc(label)}</text>
  <text font-family="DejaVu Sans, Noto Sans, Helvetica, sans-serif" font-size="${titleSize}" font-weight="700" fill="#f4f6f8">${titleTspans}</text>
  <text x="56" y="${Math.round(startY + lines.length * titleSize * 1.12 + 26)}" font-family="DejaVu Sans, Noto Sans, Helvetica, sans-serif" font-size="25" fill="#9aa4b2">${esc(artist)}</text>
  <line x1="56" y1="556" x2="584" y2="556" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1"/>
  <text x="56" y="592" font-family="DejaVu Sans, Noto Sans, Helvetica, sans-serif" font-size="16" font-weight="700" letter-spacing="2.5" fill="#7f8a99">${esc(brandName)}</text>
  <text x="584" y="592" text-anchor="end" font-family="DejaVu Sans, Noto Sans, Helvetica, sans-serif" font-size="16" fill="${accent}" fill-opacity="0.85">◈</text>
</svg>`;
}

function cardSVG({ title, artist, label, brandName }) {
  const hue = hueOf(title);
  const accent = `hsl(${hue} 78% 62%)`;
  // 26 chars at 66px keeps the longest line inside the 1056px text column.
  const lines = wrapLines(title, 26, 2);

  const titleTspans = lines
    .map((line, i) => `<tspan x="72" y="${Math.round(330 + i * 74)}">${esc(line)}</tspan>`)
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="0.6">
      <stop offset="0" stop-color="#08080c"/>
      <stop offset="0.6" stop-color="hsl(${hue} 40% 12%)"/>
      <stop offset="1" stop-color="hsl(${(hue + 30) % 360} 46% 16%)"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.86" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.42"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <circle cx="960" cy="315" r="196" fill="none" stroke="${accent}" stroke-opacity="0.28" stroke-width="2"/>
  <circle cx="960" cy="315" r="128" fill="none" stroke="${accent}" stroke-opacity="0.16" stroke-width="2"/>
  <circle cx="960" cy="315" r="22" fill="${accent}" fill-opacity="0.9"/>
  <rect x="72" y="150" width="40" height="4" rx="2" fill="${accent}"/>
  <text x="72" y="206" font-family="DejaVu Sans, Noto Sans, Helvetica, sans-serif" font-size="22" font-weight="700" letter-spacing="6" fill="${accent}">${esc(label)}</text>
  <text font-family="DejaVu Sans, Noto Sans, Helvetica, sans-serif" font-size="66" font-weight="700" fill="#f4f6f8">${titleTspans}</text>
  <text x="72" y="${Math.round(330 + lines.length * 74 + 16)}" font-family="DejaVu Sans, Noto Sans, Helvetica, sans-serif" font-size="30" fill="#9aa4b2">${esc(artist)}</text>
  <text x="72" y="556" font-family="DejaVu Sans, Noto Sans, Helvetica, sans-serif" font-size="18" font-weight="700" letter-spacing="3" fill="#7f8a99">${esc(brandName)}</text>
</svg>`;
}

export async function buildNowPlayingArt({
  title,
  artist = 'Unknown artist',
  label = 'NOW PLAYING',
  brandName = 'NEXORA MD',
} = {}) {
  const safeTitle = String(title || 'Unknown track').slice(0, 120);
  const safeArtist = String(artist || 'Unknown artist').slice(0, 80);
  const shared = { title: safeTitle, artist: safeArtist, label, brandName };

  const [cover, card] = await Promise.all([
    sharp(Buffer.from(coverSVG(shared))).jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toBuffer(),
    sharp(Buffer.from(cardSVG(shared))).jpeg({ quality: 86, chromaSubsampling: '4:4:4' }).toBuffer(),
  ]);

  return { cover, card };
}

// --- insgetInstagram ---

const BASE = 'https://insget.net';
const UA = 'Mozilla/5.0 (Linux; Android 15; RMX3930 Build/AP3A.240905.015.A2) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.8059.43 Mobile Safari/537.36';
const MAX_ITEMS = 10;

const IG_URL = /^https?:\/\/(www\.)?instagram\.com\/\S+/i;

function createJar() {
	const jar = { locale: 'en' };
	return {
		update(headers) {
			const cookies =
				(typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : null) ||
				(headers.get('set-cookie') ? [headers.get('set-cookie')] : []);
			for (const c of cookies) {
				const pair = c.split(';')[0];
				const i = pair.indexOf('=');
				if (i > 0) jar[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
			}
		},
		header: () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '),
		get: (k) => jar[k],
	};
}

async function call(jar, method, path, { form, xhr = false, binary = false, timeoutMs = 60000 } = {}) {
	const headers = {
		'User-Agent': UA,
		'Accept-Language': 'en-US,en;q=0.9',
		Cookie: jar.header(),
		Referer: `${BASE}/nl`,
	};
	if (method === 'POST') {
		headers['Content-Type'] = 'application/x-www-form-urlencoded';
		headers.Origin = BASE;
		const xsrf = jar.get('XSRF-TOKEN');
		if (xsrf) headers['X-XSRF-TOKEN'] = decodeURIComponent(xsrf);
		if (xhr) {
			headers['X-Requested-With'] = 'XMLHttpRequest';
			headers.Accept = 'application/json, text/javascript, */*; q=0.01';
		} else {
			headers.Accept = 'text/html,application/xhtml+xml,*/*;q=0.8';
		}
	}
	const res = await fetch(BASE + path, {
		method,
		headers,
		body: form ? new URLSearchParams(form).toString() : undefined,
		signal: AbortSignal.timeout(Math.max(1500, Math.min(60000, timeoutMs))),
	});
	jar.update(res.headers);
	const data = binary ? await res.arrayBuffer() : await res.text();
	return { status: res.status, headers: res.headers, data };
}

function parseItems(html) {
	const items = [];
	const forms = String(html).split(/<form[^>]+name="media-download-/).slice(1);
	for (const f of forms) {
		const token = /name="_token"\s+value="([^"]*)"/.exec(f)?.[1];
		const username = /name="username"\s+value="([^"]*)"/.exec(f)?.[1] || '';
		const opts = [...f.matchAll(/<option[^>]*value="([^"]+)"[^>]*>([^<]*)<\/option>/g)]
			.map((x) => ({ value: x[1], label: x[2].trim() }));
		if (token && opts.length) items.push({ token, username, opts });
	}
	return items;
}

function pickBest(opts) {
	const num = (o) => parseInt((o.label.match(/\d+/) || [0])[0], 10);
	const byNum = [...opts].sort((a, b) => num(b) - num(a))[0];
	if (num(byNum) > 0) return byNum;
	return opts.find((o) => /hq|hd/i.test(o.label)) || opts[0];
}

export async function insgetInstagramMedia(url, { timeoutMs = 60000 } = {}) {
	if (!IG_URL.test(String(url || ''))) throw new Error('that is not an Instagram link');
	// One request budget for the whole exchange (page, token, fetch, media), so a
	// caller with a deadline can hand over only what it has left.
	const perCall = Math.max(1500, Math.min(60000, Math.round(timeoutMs)));

	const jar = createJar();
	const page = await call(jar, 'GET', '/nl', { timeoutMs: perCall });
	if (page.status >= 400) throw new Error(`insget returned ${page.status}`);

	const csrf =
		/name="csrf-token"\s+content="([^"]+)"/.exec(page.data)?.[1] ||
		/name="_token"\s+value="([^"]+)"/.exec(page.data)?.[1];
	const form = { url };
	if (csrf) form._token = csrf;

	const fetched = await call(jar, 'POST', '/fetch', { form, xhr: true, timeoutMs: perCall });
	let json;
	try {
		json = JSON.parse(fetched.data);
	} catch {
		throw new Error(`insget /fetch was not JSON (status ${fetched.status})`);
	}
	if (!json.status) throw new Error(json.message || 'link not supported or account is private');

	const items = parseItems(json.data || '');
	if (!items.length) throw new Error('no media in that link');

	const out = [];
	for (const it of items.slice(0, MAX_ITEMS)) {
		const opt = pickBest(it.opts);
		const media = await call(jar, 'POST', '/media-download', {
			binary: true,
			timeoutMs: perCall,
			form: { _token: it.token, action_type: 'download', username: it.username, url: opt.value },
		});
		const type = String(media.headers.get('content-type') || '').split(';')[0].trim();
		if (media.status !== 200 || !/^(video|image)\//.test(type)) continue;
		const buffer = Buffer.from(media.data);
		if (!buffer.length) continue;
		out.push({
			buffer,
			mimetype: type,
			isVideo: type.startsWith('video/'),
			username: it.username,
		});
	}

	if (!out.length) throw new Error('insget returned no downloadable media');
	return out;
}

// --- reelSource ---

const DIRECT_VIDEO = /\.(mp4|m4v|mov|webm)(?:$|[?#])/i;

const hostOf = (url) => {
	try {
		return new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
	} catch {
		return '';
	}
};

const cleanCreator = (value) => {
	const v = String(value ?? '').trim();
	if (!v) return '';
	// Reseller handles and extractor placeholders, never the uploader.
	if (/^@?(prm2|instagram|insta|ig)$/i.test(v)) return '';
	if (/instagram\.com|i\.instagram/i.test(v)) return '';
	return v.startsWith('@') ? v : `@${v}`;
};

const creatorFromIgPath = (url) => {
	try {
		const parts = new URL(url).pathname.split('/').filter(Boolean);
		const kindAt = parts.findIndex((p) => /^(reel|reels|p|tv)$/i.test(p));
		if (kindAt > 0) return cleanCreator(parts[kindAt - 1]);
	} catch {
	}
	return '';
};

const parseIgTitle = (title) => {
	const m = String(title || '').match(/^(.*?)\s+on Instagram(?:\s*[:,-]?\s*["\u201c]?(.*?)["\u201d]?)?\s*$/s);
	if (!m) return { creator: '', caption: '' };
	return { creator: cleanCreator(m[1]), caption: decodeEntities(m[2] || '').trim() };
};

async function readOpenGraph(url, timeoutMs = 8000) {
	try {
		const res = await fetch(url, {
			headers: {
				// Instagram serves its og tags to crawler UAs; a desktop Chrome UA
				// gets the login wall with no metadata in it.
				'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
				'Accept-Language': 'en-US,en;q=0.9',
			},
			redirect: 'follow',
			signal: AbortSignal.timeout(timeoutMs),
		});
		if (!res.ok) return {};
		const html = await res.text();
		const pick = (prop) => {
			const re = new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
			const alt = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${prop}["']`, 'i');
			return (html.match(re) || html.match(alt) || [])[1] || '';
		};
		return {
			title: decodeEntities(pick('og:title')),
			image: decodeEntities(pick('og:image')),
		};
	} catch {
		return {};
	}
}

const decodeEntities = (s) =>
	String(s || '')
		.replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
		.replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
		.replace(/&amp;/g, '&')
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.trim();

async function firstPlayable(candidates, deadline = null) {
	for (const c of candidates) {
		if (!c?.url || !/^https?:\/\//i.test(c.url)) continue;
		// Sniffing is a full fetch per candidate; on a deadline, one is enough.
		if (deadline?.expired()) return null;
		if (await sniffIsVideo(c.url)) return c;
	}
	return null;
}

export async function resolveReelSource(rawUrl, { budgetMs } = {}) {
	const deadline = startDeadline(budgetMs ?? (Number(process.env.REEL_RESOLVE_BUDGET_MS) || 45000));
	try {
		return await resolveWithinBudget(rawUrl, deadline);
	} catch (err) {
		// A hop that aborted because the budget ran out must read as the budget,
		// not as "The operation was aborted due to timeout" — the caller shows
		// this text to a person.
		if (deadline.expired() && /abort|timeout|timed out/i.test(err?.message || '')) {
			deadline.assert('the last route');
		}
		throw err;
	}
}

async function resolveWithinBudget(rawUrl, deadline) {
	const url = String(rawUrl ?? '').trim();
	if (!/^https?:\/\//i.test(url)) {
		throw new Error('That is not a link I can open. Send a full https:// URL.');
	}

	if (DIRECT_VIDEO.test(url)) {
		return {
			videoUrl: url,
			thumbnailUrl: '',
			creator: '',
			title: '',
			source: hostOf(url).includes('instagram') ? 'IG' : 'WEB',
		};
	}

	const host = hostOf(url);

	if (/(^|\.)instagram\.com$|(^|\.)instagr\.am$/.test(host)) {
		// Metadata only — a slow og scrape must not eat the budget the media
		// routes need, so it gets a slice and its failure is already silent.
		const og = await readOpenGraph(url, deadline.left(8000));
		const fromTitle = parseIgTitle(og.title);
		const creator = creatorFromIgPath(url) || fromTitle.creator;
		const caption = fromTitle.caption;

		// Route 1: the tioo scraper hands back direct URLs, which is the cheap
		// path. Its allowance is shared and runs dry (HTTP 401) most days, so a
		// failure here is expected, not exceptional.
		try {
			deadline.assert('the scraper route');
			const items = await instagramDownload(url, {
				maxRetries: 1,
				timeout: Math.max(4000, Math.min(9000, deadline.remaining())),
			});
			const playable = await firstPlayable(items, deadline);
			if (playable) {
				return {
					videoUrl: playable.url,
					thumbnailUrl: playable.thumbnail || og.image || '',
					creator: creator || cleanCreator(playable.creator),
					title: decodeEntities(playable.title) || caption || '',
					source: 'IG',
				};
			}
		} catch (err) {
			console.warn('[reelSource] instagram scraper route failed:', err.message);
		}

		// Route 2: insget.net. Independent of the tioo quota, but it hands back
		// bytes over a tokenised POST, so the card has to rehost a buffer.
		deadline.assert('the backup extractor');
		const media = await insgetInstagramMedia(url, { timeoutMs: deadline.left(45000) });
		const video = media.find((m) => m.isVideo);
		if (!video) {
			throw new Error('That Instagram link has no video in it. Reels and video posts only; a photo post belongs to .ig.');
		}
		return {
			videoBuffer: video.buffer,
			videoMime: video.mimetype,
			thumbnailUrl: og.image || '',
			creator: creator || cleanCreator(video.username),
			title: caption || '',
			source: 'IG',
		};
	}

	if (/(^|\.)tiktok\.com$/.test(host)) {
		deadline.assert('the TikTok route');
		const data = await tiktokDownload(url);
		const playable = await firstPlayable([{ url: data.video, thumbnail: data.thumbnail }]);
		if (!playable) throw new Error('TikTok returned no playable video for that link.');
		return {
			videoUrl: playable.url,
			thumbnailUrl: data.thumbnail || '',
			creator: cleanCreator(data.author),
			title: decodeEntities(data.title) || '',
			source: 'TT',
		};
	}

	if (/(^|\.)facebook\.com$|(^|\.)fb\.watch$/.test(host)) {
		deadline.assert('the Facebook route');
		const data = await facebookDownload(url);
		const playable = await firstPlayable([{ url: data.hd }, { url: data.sd }]);
		if (!playable) throw new Error('Facebook returned no playable video for that link.');
		return {
			videoUrl: playable.url,
			thumbnailUrl: '',
			creator: '',
			title: decodeEntities(data.title) || '',
			source: 'FB',
		};
	}

	if (/(^|\.)(twitter\.com|x\.com)$/.test(host)) {
		deadline.assert('the X route');
		const data = await twitterDownload(url);
		const playable = await firstPlayable([{ url: data.url }]);
		if (!playable) throw new Error('X returned no playable video for that link.');
		return {
			videoUrl: playable.url,
			thumbnailUrl: '',
			creator: '',
			title: decodeEntities(data.title) || '',
			source: 'X',
		};
	}

	// Unknown host: only accept it if the URL itself is a video we can sniff.
	deadline.assert('the link probe');
	if (await sniffIsVideo(url)) {
		return { videoUrl: url, thumbnailUrl: '', creator: '', title: '', source: 'WEB' };
	}

	throw new Error(`I cannot turn ${host || 'that link'} into a playable video. Send a direct .mp4 URL, or an Instagram / TikTok / Facebook / X link.`);
}
