/**
 * Search sticker packs by keyword and send one native WhatsApp pack.
 *
 * Results are downloaded first and sent as one `stickerPackMessage` instead
 * of one WhatsApp message per sticker. This keeps bulk searches useful
 * without flooding the chat.
 */
import brand from '../../../config/brand.js';
import config from '../../../config/index.js';

const API_BASE = 'https://getstickerpack.com/api/v1/stickerdb';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
const MAX_PACK_SIZE = 60; // WhatsApp hard limit
const DEFAULT_PACK_SIZE = 10;
const FETCH_TIMEOUT_MS = 15000;
const MAX_STICKER_BYTES = 5 * 1024 * 1024;

async function searchPack(query) {
  try {
    const res = await fetch(`${API_BASE}/search`, {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        'Content-Type': 'application/json',
        'Referer': 'https://getstickerpack.com/',
        'Origin': 'https://getstickerpack.com',
      },
      body: JSON.stringify({ query, page: 1, size: 20 }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`search endpoint returned ${res.status}`);
    const json = await res.json();
    if (Array.isArray(json?.data)) return json.data;
    return [];
  } catch (error) {
    console.log('[STICKERSEARCH] Search error:', error.message);
    return [];
  }
}

async function getDetail(slug) {
  try {
    const id = slug.includes('/') ? slug.split('/').pop() : slug;
    const res = await fetch(`${API_BASE}/stickers/${encodeURIComponent(id)}`, {
      headers: { 'User-Agent': UA, 'Referer': 'https://getstickerpack.com/' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`detail endpoint returned ${res.status}`);
    const json = await res.json();
    const data = json?.data;
    if (!data || !Array.isArray(data.images)) return null;
    return {
      title: data.title,
      stickers: data.images.map((i) => `https://s3.getstickerpack.com/${i.url}`),
    };
  } catch (error) {
    console.log('[STICKERSEARCH] Detail error:', error.message);
    return null;
  }
}

async function downloadSticker(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, 'Referer': 'https://getstickerpack.com/' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`sticker returned ${res.status}`);
  const declaredLength = Number(res.headers.get('content-length') || 0);
  if (declaredLength > MAX_STICKER_BYTES) throw new Error('sticker is too large');
  const buffer = Buffer.from(await res.arrayBuffer());
  if (!buffer.length || buffer.length > MAX_STICKER_BYTES) throw new Error('sticker is empty or too large');
  return buffer;
}

function configuredPackSize() {
  const configured = Number(config.media?.stickerPackSize || DEFAULT_PACK_SIZE);
  return Math.max(1, Math.min(MAX_PACK_SIZE, Number.isFinite(configured) ? configured : DEFAULT_PACK_SIZE));
}

function parseRequest(args) {
  const raw = args.join(' ').trim();
  const countMatch = raw.match(/\s+(\d{1,2})\s*$/);
  const requestedCount = countMatch ? Number.parseInt(countMatch[1], 10) : null;
  const query = (countMatch ? raw.slice(0, countMatch.index) : raw).trim();
  return {
    query,
    count: Math.max(1, Math.min(configuredPackSize(), requestedCount || configuredPackSize())),
  };
}

function packName(title, query) {
  const value = String(title || query || 'Sticker search').replace(/[\r\n]/g, ' ').trim();
  return `NEXORA • ${value}`.slice(0, 64);
}

/** Download unique results concurrently; the send remains a single message. */
export async function downloadStickerPack(urls, count) {
  const uniqueUrls = [...new Set(urls)].slice(0, count);
  const results = await Promise.allSettled(uniqueUrls.map(downloadSticker));
  return results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
}

export default {
  name: 'stickersearch',
  aliases: ['stickers'],
  category: 'download',
  description: 'Search sticker packs by keyword and send the results as one WhatsApp sticker pack. Usage: .stickers <keyword> [count].',
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const { query, count } = parseRequest(args);
    if (!query) {
      return m.reply(`*STICKER SEARCH*\n\nUse ${p}stickers <keyword> [count]\nExample: ${p}stickers anime 10\nAlias: ${p}stickersearch`);
    }

    await sock.sendMessage(m.from, { react: { text: '⏳', key: m.key } });

    const packs = await searchPack(query);
    if (!Array.isArray(packs) || !packs.length) {
      await sock.sendMessage(m.from, { react: { text: '❌', key: m.key } });
      return m.reply(`No sticker packs found for “${query}”. Try another keyword or try again later.`);
    }

    const selected = packs[Math.floor(Math.random() * packs.length)];
    const detail = await getDetail(selected.slug || selected.title);

    if (!detail?.stickers?.length) {
      return m.reply(`Failed to fetch pack details for ${selected.title || query}.`);
    }

    const urls = detail.stickers.slice(0, count);
    await m.reply(`> Pack: *${detail.title || query}*\n> Downloading ${urls.length} sticker(s) and preparing one pack…`);
    const buffers = await downloadStickerPack(urls, count);
    if (!buffers.length) {
      await sock.sendMessage(m.from, { react: { text: '❌', key: m.key } });
      return m.reply('Could not download any stickers from that pack. The source host may be unavailable.');
    }

    try {
      await sock.sendMessage(m.from, {
        stickers: buffers.map((data) => ({ data })),
        cover: buffers[0],
        name: packName(detail.title, query),
        publisher: brand.name,
        description: `Keyword: ${query} • ${buffers.length} sticker${buffers.length === 1 ? '' : 's'}`,
      }, { quoted: m });
      await sock.sendMessage(m.from, { react: { text: '✅', key: m.key } });
      const failed = urls.length - buffers.length;
      const suffix = failed > 0 ? `\n⚠️ ${failed} sticker(s) could not be downloaded.` : '';
      return m.reply(`✅ Sent one sticker pack with ${buffers.length} sticker${buffers.length === 1 ? '' : 's'} — much less chat spam.${suffix}`);
    } catch (error) {
      console.error('[STICKERSEARCH] Pack send error:', error);
      await sock.sendMessage(m.from, { react: { text: '❌', key: m.key } });
      return m.reply(`Failed to send the sticker pack: ${error.message}`);
    }
  },
};
