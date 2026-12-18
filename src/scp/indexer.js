import crypto from 'crypto';
import axios from 'axios';
import * as cheerio from 'cheerio';
import { scpStore } from './store.js';

export const SCP_BASE_URL = (process.env.SCP_SOURCE_URL || 'https://scp-wiki.wikidot.com').replace(/\/$/, '');
const USER_AGENT = process.env.SCP_USER_AGENT || 'NexoraFlex-SCPIndexer/1.0 (+https://github.com/boyde1317-byte/NexoraFlex)';
const MIN_DELAY_MS = Math.max(500, Number(process.env.SCP_THROTTLE_MS || 1500));
const MAX_RETRIES = Math.max(0, Number(process.env.SCP_MAX_RETRIES || 3));

let lastRequestAt = 0;
async function politeGet(url) {
  const wait = MIN_DELAY_MS - (Date.now() - lastRequestAt);
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
  let error;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      lastRequestAt = Date.now();
      const response = await axios.get(url, { timeout: 20000, responseType: 'text', headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xml' } });
      return response.data;
    } catch (err) {
      error = err;
      if (attempt === MAX_RETRIES || (err.response && ![408, 425, 429, 500, 502, 503, 504].includes(err.response.status))) break;
      await new Promise(resolve => setTimeout(resolve, Math.min(30000, 1000 * 2 ** attempt)));
    }
  }
  throw error;
}

function cleanText(value) { return String(value || '').replace(/\s+/g, ' ').trim(); }
function absoluteUrl(href) { try { return new URL(href, SCP_BASE_URL).href.split('#')[0]; } catch { return null; } }
function classify(url, title = '') {
  const slug = new URL(url).pathname.slice(1).toLowerCase();
  if (/^scp-\d+/.test(slug) || /^scp-\d+-/.test(slug)) return 'scp';
  if (slug.includes('tale') || /tale/i.test(title)) return 'tale';
  if (slug.includes('goi') || /goi format/i.test(title)) return 'goi-format';
  return 'page';
}

export function parseSCPPage(html, url) {
  const $ = cheerio.load(html);
  const title = cleanText($('#page-title').text() || $('title').first().text()).replace(/\s*[|–-]\s*SCP Foundation.*$/i, '');
  const body = $('#page-content').clone();
  body.find('script,style,noscript,.page-tags,.footer-wikiwalk-nav,.licensebox,.creditRate').remove();
  const content = cleanText(body.text());
  const imageBlock = body.find('.scp-image-block').first();
  let imageElement = imageBlock.find('img').first();
  if (!imageElement.length) imageElement = body.find('img').first();
  const imageSource = imageElement.attr('src') || imageElement.attr('data-src') || imageElement.attr('data-original')
    || $('meta[property="og:image"]').attr('content') || $('meta[name="twitter:image"]').attr('content');
  let imageUrl = imageSource && !/^data:/i.test(imageSource) ? absoluteUrl(imageSource) : null;
  if (imageUrl) {
    try {
      const parsedImageUrl = new URL(imageUrl);
      if (!['http:', 'https:'].includes(parsedImageUrl.protocol)) imageUrl = null;
      else {
        parsedImageUrl.protocol = 'https:';
        imageUrl = parsedImageUrl.href;
      }
    } catch {
      imageUrl = null;
    }
  }
  const imageCaption = cleanText(imageBlock.find('.scp-image-caption').text() || imageElement.attr('alt')) || null;
  const tags = [];
  $('.page-tags a, #page-tags a, a[href*="/system:page-tags/tag/"]').each((_, el) => {
    const tag = cleanText($(el).text()).replace(/^#/, '');
    if (tag) tags.push(tag);
  });
  const ratingText = cleanText($('.page-rate-widget-box, .rate-box').text());
  const rating = ratingText.match(/[-+]?\d+/)?.[0];
  const number = title.match(/\bSCP[- ]?(\d{3,4})(?:-[A-Z])?\b/i)?.[0] || null;
  const author = cleanText($('.creditRate, .author, .page-author').first().text()).replace(/^by\s+/i, '') || null;
  const slug = new URL(url).pathname.replace(/^\//, '') || url;
  const excerpt = content.slice(0, 400);
  return { url, slug, type: classify(url, title), title: title || slug, number, author, rating: rating ? Number(rating) : null, imageUrl, imageCaption, content, excerpt, tags, contentHash: crypto.createHash('sha256').update(content).digest('hex') };
}

export async function discoverUrls({ limit = Number(process.env.SCP_PAGE_LIMIT || 100), includeNonScp = false } = {}) {
  const urls = new Set();
  try {
    const sitemap = await politeGet(`${SCP_BASE_URL}/sitemap.xml`);
    const $ = cheerio.load(sitemap, { xmlMode: true });
    $('loc').each((_, el) => { const url = absoluteUrl($(el).text()); if (url && new URL(url).hostname === new URL(SCP_BASE_URL).hostname) urls.add(url); });
  } catch (err) { console.warn('[SCP] sitemap unavailable:', err.message); }
  if (!urls.size) {
    const seedPages = ['/scp-hub', '/new-pages-feed', '/scp-series-1', '/scp-series-2', '/scp-series-3', '/scp-series-4', '/scp-series-5', '/scp-series-6', '/scp-series-7', '/scp-series-8', '/scp-series-9'];
    for (const seed of seedPages) {
      try {
        const $ = cheerio.load(await politeGet(`${SCP_BASE_URL}${seed}`));
        $('a[href]').each((_, el) => { const url = absoluteUrl($(el).attr('href')); if (url && url.includes('scp-')) urls.add(url); });
      } catch (err) { console.warn(`[SCP] discovery seed failed ${seed}:`, err.message); }
    }
  }
  const filtered = [...urls].filter(url => includeNonScp || classify(url) === 'scp').sort();
  const cursor = scpStore.getState('discovery_cursor', '');
  const start = cursor ? Math.max(0, filtered.indexOf(cursor) + 1) : 0;
  // Rotate at the checkpoint rather than stopping at the end. This keeps each
  // run incremental while eventually revisiting old pages for edits and making
  // room for newly discovered URLs inserted earlier in the sorted sitemap.
  const rotated = filtered.slice(start).concat(filtered.slice(0, start));
  return rotated.slice(0, limit);
}

export async function syncSCP({ limit = Number(process.env.SCP_PAGE_LIMIT || 100), includeNonScp = false } = {}) {
  const urls = await discoverUrls({ limit, includeNonScp });
  let added = 0; let changed = 0; let failed = 0;
  for (const url of urls) {
    try {
      const page = parseSCPPage(await politeGet(url), url);
      if (!page.content) continue;
      const previous = scpStore.getByUrl(url);
      scpStore.upsertPage(page);
      if (!previous) added++; else if (previous.content_hash !== page.contentHash) changed++;
      scpStore.setState('discovery_cursor', url);
    } catch (err) { failed++; console.warn(`[SCP] failed ${url}:`, err.message); }
  }
  scpStore.setState('last_sync_at', new Date().toISOString());
  return { discovered: urls.length, added, changed, failed, total: scpStore.count() };
}

export { politeGet };
