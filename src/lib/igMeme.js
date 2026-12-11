/**
 * igMeme.js — Instagram-post-style meme renderer.
 *
 * Ported from Claudev's CANVASKU `.igrandom` plugin (templates and the
 * stretch/zone technique are his). The art is twelve template photos whose
 * empty area gets the caption: the empty side is found by scoring two
 * candidate boxes for brightness and variance, so the same code works
 * whether the subject sits left or right.
 *
 * Differences from the original:
 *   - ESM and no axios: the house uses global fetch, and axios adds nothing
 *     here. Both the templates and the font come from third-party hosts, so
 *     everything is cached on disk and a failed fetch is never fatal.
 *   - Cache lives under data/igrandom/ (the mounted volume, like crmdb.db)
 *     instead of media/, which sits on the container's ephemeral root and
 *     would re-download twelve photos after every deploy.
 *   - The font is registered from the cache when present, and the renderer
 *     falls back to the narrow sans that ships with @napi-rs/canvas before
 *     plain sans-serif, so a dead GitHub link costs fidelity, not the reply.
 *   - Text is capped (MAX_TEXT) instead of overflowing the photo: the font
 *     loop stops at 20px, so beyond a point the caption just runs out of the
 *     frame and the meme looks broken.
 */

import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import fs from 'fs';
import path from 'path';
import { writeFile } from 'fs/promises';

export const MAX_TEXT = 160;

const TEMPLATE_URLS = [
  'https://i.ibb.co/JjBxz3pF/claudev-48e6c962.jpg',
  'https://i.ibb.co/1YsKmQ8H/claudev-692cc535.jpg',
  'https://i.ibb.co/2YN0HMY2/claudev-65ddf4ee.jpg',
  'https://i.ibb.co/KcP1VHrD/claudev-9fb596a3.jpg',
  'https://i.ibb.co/HpfQsKgf/claudev-bd47e63c.jpg',
  'https://i.ibb.co/6cDpQYHN/claudev-33b5550b.jpg',
  'https://i.ibb.co/LdXvf2GQ/claudev-964f2424.jpg',
  'https://i.ibb.co/Z6fD5VPS/claudev-8147e88a.jpg',
  'https://i.ibb.co/cSwzDTxs/claudev-648a3a95.jpg',
  'https://i.ibb.co/WNPyMThM/claudev-92f8aac8.jpg',
];

const FONT_URL =
  'https://raw.githubusercontent.com/rzkrohan/Font/2e114f4712fbab9e290cb822ab7bfe0b02bbcaab/arialnarrow.ttf';

const CACHE_DIR = path.join(process.cwd(), 'data', 'igrandom');
const TPL_DIR = path.join(CACHE_DIR, 'templates');
const FONT_PATH = path.join(CACHE_DIR, 'arialnarrow.ttf');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36';

async function downloadBuffer(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: '*/*', Referer: new URL(url).origin + '/' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`fetch ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

let fontReady = null;

/** Register the narrow face once. Never throws: a missing font is cosmetic. */
export async function ensureFont() {
  if (fontReady) return fontReady;

  fontReady = (async () => {
    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      if (!fs.existsSync(FONT_PATH)) {
        const buf = await downloadBuffer(FONT_URL);
        if (buf && buf.length > 2048) await writeFile(FONT_PATH, buf);
      }
      if (fs.existsSync(FONT_PATH)) {
        try {
          GlobalFonts.registerFromPath(FONT_PATH, 'Arial Narrow');
        } catch (_) { /* already registered, or an unreadable file */ }
      }
    } catch (_) { /* offline: fall through to the local narrow face */ }
    return true;
  })();

  return fontReady;
}

/** Pick the face to draw with, best available first. */
export function pickFontFamily() {
  const has = (name) => {
    try { return GlobalFonts.has(name); } catch (_) { return false; }
  };
  if (has('Arial Narrow')) return 'Arial Narrow';
  if (has('Nimbus Sans Narrow')) return 'Nimbus Sans Narrow';
  return 'sans-serif';
}

/**
 * Score a candidate box for "empty": bright and flat scores high, busy and
 * dark scores low. Same weights as the original, kept because the twelve
 * templates were framed around them.
 */
export function detectEmptyTextZone(img, probe = null) {
  const W = img.width;
  const H = img.height;
  const canvas = probe || createCanvas(W, H);
  const ctx = probe ? probe.getContext('2d') : canvas.getContext('2d');
  if (!probe) ctx.drawImage(img, 0, 0, W, H);

  const scoreBox = (xRatio, yRatio, wRatio, hRatio) => {
    const sx = Math.floor(W * xRatio);
    const sy = Math.floor(H * yRatio);
    const sw = Math.max(10, Math.floor(W * wRatio));
    const sh = Math.max(10, Math.floor(H * hRatio));
    const { data } = ctx.getImageData(sx, sy, sw, sh);

    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;

    for (let i = 0; i < data.length; i += 16) {
      sumR += data[i];
      sumG += data[i + 1];
      sumB += data[i + 2];
      count++;
    }

    const avgR = sumR / count;
    const avgG = sumG / count;
    const avgB = sumB / count;

    let variance = 0;
    for (let i = 0; i < data.length; i += 16) {
      const dr = data[i] - avgR;
      const dg = data[i + 1] - avgG;
      const db = data[i + 2] - avgB;
      variance += dr * dr + dg * dg + db * db;
    }
    variance /= count;

    const brightness = (avgR + avgG + avgB) / 3;
    return brightness * 2.2 - Math.sqrt(variance) * 1.8;
  };

  const leftScore = scoreBox(0.11, 0.27, 0.34, 0.28);
  const rightScore = scoreBox(0.55, 0.27, 0.34, 0.28);

  if (rightScore > leftScore + 18) {
    return { cx: 0.73, cy: 0.43, w: 0.43, h: 0.31 };
  }

  const innerLeftScore = scoreBox(0.36, 0.30, 0.14, 0.25);
  if (innerLeftScore < leftScore - 45) {
    return { cx: 0.275, cy: 0.395, w: 0.39, h: 0.29 };
  }

  return { cx: 0.295, cy: 0.405, w: 0.44, h: 0.30 };
}

/** Short, punchy lines: the post style breaks every couple of words. */
export function wrapMemeLines(content, maxChars = 11, maxWords = 2) {
  const paragraphs = String(content || '').split(/\r?\n/);
  const lines = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    let line = [];

    for (const word of words) {
      // A word wider than a line cannot be wrapped, so it is split. The
      // original pushed it whole and the caption ran off the photo.
      if (word.length > maxChars) {
        if (line.length) { lines.push(line.join(' ')); line = []; }
        for (let i = 0; i < word.length; i += maxChars) lines.push(word.slice(i, i + maxChars));
        continue;
      }

      const totalChars = line.join('').length + word.length;
      if (line.length >= maxWords || totalChars > maxChars) {
        if (line.length) lines.push(line.join(' '));
        line = [word];
      } else {
        line.push(word);
      }
    }
    if (line.length) lines.push(line.join(' '));
  }

  return lines.length ? lines : ['...'];
}

let warming = false;

/** Fetch one uncached template in the background. Never blocks, never throws. */
function warmOneTemplate(indexed) {
  if (warming) return;
  warming = true;

  const missing = indexed.filter((item) => !fs.existsSync(item.file));
  const pick = missing[Math.floor(Math.random() * missing.length)];
  if (!pick) {
    warming = false;
    return;
  }

  (async () => {
    try {
      const buf = await downloadBuffer(pick.url);
      if (buf && buf.length > 2048) await writeFile(pick.file, buf);
    } catch (_) { /* dead or offline: try again on a later render */ }
    finally { warming = false; }
  })();
}

/** A cached template, shuffled so repeats do not look like a stuck bot. */
export async function getRandomTemplate() {
  fs.mkdirSync(TPL_DIR, { recursive: true });

  const indexed = TEMPLATE_URLS.map((url, idx) => ({
    id: `tpl_${String(idx + 1).padStart(2, '0')}`,
    url,
    file: path.join(TPL_DIR, `tpl_${String(idx + 1).padStart(2, '0')}.jpg`),
  }));

  // Serve from disk whenever anything is cached. Two of the twelve original
  // URLs are dead, and reaching for the network on every render meant a dead
  // one could stall a reply for its whole timeout before falling through.
  const cached = indexed.filter((item) => fs.existsSync(item.file));
  const candidates = (cached.length ? cached : indexed).sort(() => Math.random() - 0.5);

  // Cache-first is what keeps replies fast, but a cache of one template is
  // the same meme forever. So each render quietly pulls one more in the
  // background until the set is complete: variety grows without a reply ever
  // waiting on the network.
  if (cached.length && cached.length < indexed.length) warmOneTemplate(indexed);

  for (const item of candidates) {
    try {
      if (!fs.existsSync(item.file)) {
        const buf = await downloadBuffer(item.url);
        if (buf && buf.length > 2048) await writeFile(item.file, buf);
      }
      if (fs.existsSync(item.file)) {
        const img = await loadImage(item.file);
        return { img, zone: detectEmptyTextZone(img), id: item.id };
      }
    } catch (_) { /* try the next template */ }
  }

  throw new Error('no template could be downloaded');
}

/**
 * Draw the caption onto a random template.
 * @param {string} text
 * @returns {Promise<{buffer: Buffer, zone: object, templateId: string, lines: string[], fontSize: number}>}
 */
export async function renderIgMeme(text) {
  const content = String(text || '').trim();
  if (!content) throw new Error('Nothing to render');

  await ensureFont();
  const { img: tplImg, zone, id } = await getRandomTemplate();

  const W = tplImg.width;
  const H = tplImg.height;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(tplImg, 0, 0, W, H);

  const fontFamily = pickFontFamily();
  const stretchX = 0.95;
  const stretchY = 1.95;
  const lineSpacing = 0.86;

  const centerX = Math.round(W * zone.cx);
  const centerY = Math.round(H * zone.cy);
  const areaWidth = Math.round(W * zone.w);
  const areaHeight = Math.round(H * zone.h);

  const lines = wrapMemeLines(content, 11, 2);

  let fontSize = Math.round(W * 0.084);
  // 14, not 20: a 160-character single token needs 15 lines, and at a 20px
  // floor that block is still taller than the zone.
  const minFontSize = 14;

  while (fontSize > minFontSize) {
    ctx.font = `${fontSize}px "${fontFamily}"`;
    const lh = fontSize * lineSpacing * stretchY;
    const widthFits = lines.every((t) => ctx.measureText(t).width * stretchX <= areaWidth);
    const heightFits = lines.length * lh <= areaHeight;
    if (widthFits && heightFits) break;
    fontSize -= 2;
  }

  ctx.font = `${fontSize}px "${fontFamily}"`;
  try { ctx.letterSpacing = '-2px'; } catch (_) { /* older canvas builds */ }
  ctx.fillStyle = '#182421';
  ctx.globalAlpha = 0.92;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lineHeight = fontSize * lineSpacing * stretchY;
  const totalHeight = lines.length * lineHeight;
  const startY = centerY - totalHeight / 2 + lineHeight / 2;

  lines.forEach((lineText, i) => {
    const y = startY + i * lineHeight;
    ctx.save();
    ctx.translate(centerX, y);
    ctx.scale(stretchX, stretchY);
    ctx.fillText(lineText, 0, 0);
    ctx.restore();
  });

  ctx.globalAlpha = 1;

  return {
    buffer: await canvas.encode('jpeg', 92),
    width: W,
    height: H,
    zone,
    templateId: id,
    lines,
    fontSize,
  };
}

export default { renderIgMeme, getRandomTemplate, detectEmptyTextZone, wrapMemeLines, pickFontFamily, ensureFont, MAX_TEXT };
