/**
 * bratCanvas.js — render "brat" cover art locally.
 *
 * The house .brat used to fetch its image from a Hugging Face Space, so the
 * command died whenever that Space slept, moved or rate-limited. This draws
 * the same thing in-process with @napi-rs/canvas, already a dependency and a
 * prebuilt binary, so there is nothing to fetch and nothing to time out.
 *
 * The art itself: square, white, black sans text centred both ways, tight
 * leading, one soft blur pass. The font auto-fits — it shrinks until the
 * wrapped block sits inside the safe area — so a 200-character line still
 * lands inside the frame instead of spilling off the edge.
 */
import { createCanvas } from '@napi-rs/canvas';

export const MAX_TEXT = 200;

const SIZE = 1000;
const SAFE_RATIO = 0.88;
const MAX_FONT = 170;
const MIN_FONT = 26;
const FONT_STEP = 2;
const FONT_STACK = '"Nimbus Sans", "Helvetica Neue", Arial, sans-serif';

/**
 * Break text into lines that fit `maxWidth`.
 * A single word longer than the line is split by characters, so one absurd
 * token cannot push the block outside the frame.
 *
 * @param {{ measureText: Function }} ctx
 * @param {string} text
 * @param {number} maxWidth
 * @returns {string[]}
 */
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

/**
 * Draw brat-style art for `text`.
 *
 * @param {string} text
 * @param {{ size?: number, blur?: number }} [options]
 * @returns {{ buffer: Buffer, width: number, height: number, fontSize: number, lines: string[] }}
 */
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

export default renderBrat;
