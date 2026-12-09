/**
 * nowPlayingArt.js — the two images a "Now Playing" bubble needs.
 *
 * The rich card in `src/plugins/media/nowplaying.js` carries its media in
 * `botMetadata.unifiedResponseMutation.mediaDetailsMetadataList`, and the
 * card's own sections point at two of those slots by name ("Photo: Cover",
 * "Photo: Now Playing"). Nothing can be fetched from a remote host for that:
 * both images are uploaded from here, so they are drawn locally with sharp
 * from SVG instead of depending on an artwork API.
 *
 *   cover  — 640x640 square, the album-art slot
 *   card   — 1200x630 banner, the wide "Now Playing" strip
 *
 * Everything is derived from the title: the hue comes from a hash of it, so
 * the same song always gets the same colour, and two different songs in a
 * chat never look identical. No text is trusted — every value is XML-escaped
 * before it reaches the SVG.
 *
 * Fonts are a host concern: sharp renders text through fontconfig, so a host
 * with no fonts installed gets the gradient and rings without the lettering.
 * The layout never depends on the text being there.
 */
import sharp from 'sharp';

const XML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => XML_ESCAPES[c]);

/** Deterministic hue (0-359) from the song title. */
function hueOf(text) {
  let h = 0;
  for (const ch of String(text || 'nexora')) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}

/** Greedy word wrap; long words are hard-split so nothing overflows the art. */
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

/**
 * Draws both images.
 *
 * @param {object} opts
 * @param {string} opts.title
 * @param {string} [opts.artist]
 * @param {string} [opts.label='NOW PLAYING']
 * @param {string} [opts.brandName='NEXORA MD']
 * @returns {Promise<{ cover: Buffer, card: Buffer }>}  jpeg buffers
 */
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

export default { buildNowPlayingArt };
