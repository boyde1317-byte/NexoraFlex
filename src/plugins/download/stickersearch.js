import { Sticker, StickerTypes } from 'wa-sticker-formatter';
import brand from '../../../config/brand.js';
import config from '../../../config/index.js';
import { pinterestSearch } from '../../lib/downloader.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Search images by keyword, convert them to stickers, and send one WhatsApp sticker pack.',
  imageReturned: 'image returned {status}',
  imageIsTooLarge: 'image is too large',
  imageIsEmptyOr: 'image is empty or too large',
  stickerSearchUseStickers: '*STICKER SEARCH*\n\nUse {prefix}stickers <keyword> [count]\nExample: {prefix}stickers anime 10\nAlias: {prefix}stickersearch',
  noImagesFoundFor: 'No images found for “{query}”. The image search service may be unavailable; try again later.',
  noImagesFoundFor2: 'No images found for “{query}”. Try another keyword.',
  keywordDownloadingImageS: '> Keyword: *{query}*\n> Downloading {count} image(s), converting to stickers, and preparing one pack…',
  couldNotDownloadOr: 'Could not download or convert any images. The image host may be unavailable.',
  packDescription: 'Keyword: {query} • {count} sticker{plural}',
  imageSCouldNot: '{failed} image(s) could not be converted.',
  downloadedAndConvertedImage: 'Downloaded and converted {count} image{plural} into one sticker pack.{suffix}',
  failed: 'Failed to send the sticker pack: {error}',
};

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
const MAX_PACK_SIZE = 60; // WhatsApp hard limit
const DEFAULT_PACK_SIZE = 10;
const FETCH_TIMEOUT_MS = 15000;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

async function downloadImage(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Referer: 'https://www.pinterest.com/' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(fill(TEXT.imageReturned, { status: res.status }));
  const declaredLength = Number(res.headers.get('content-length') || 0);
  if (declaredLength > MAX_IMAGE_BYTES) throw new Error(TEXT.imageIsTooLarge);
  const buffer = Buffer.from(await res.arrayBuffer());
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) throw new Error(TEXT.imageIsEmptyOr);
  return buffer;
}

async function imageToSticker(buffer) {
  return new Sticker(buffer, {
    pack: brand.name,
    author: brand.creator,
    type: StickerTypes.FULL,
    quality: 70,
  }).toBuffer();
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

function packName(query) {
  return `NEXORA • ${String(query || 'Image search').replace(/[\r\n]/g, ' ').trim()}`.slice(0, 64);
}

/** Download unique images and convert each one before the single pack send. */
export async function downloadStickerPack(urls, count) {
  const uniqueUrls = [...new Set(urls)].slice(0, count);
  const results = await Promise.allSettled(
    uniqueUrls.map(async (url) => imageToSticker(await downloadImage(url))),
  );
  return results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
}

export default {
  name: 'stickersearch',
  aliases: ['stickers'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const { query, count } = parseRequest(args);
    if (!query) {
      return m.reply(fill(TEXT.stickerSearchUseStickers, { prefix: p }));
    }

    await sock.sendMessage(m.from, { react: { text: '⏳', key: m.key } });
    let images;
    try {
      images = await pinterestSearch(query);
    } catch {
      await sock.sendMessage(m.from, { react: { text: '❌', key: m.key } });
      return m.reply(fill(TEXT.noImagesFoundFor, { query: query }));
    }

    const imageUrls = images.map((item) => item.image).filter(Boolean).slice(0, count);
    if (!imageUrls.length) {
      await sock.sendMessage(m.from, { react: { text: '❌', key: m.key } });
      return m.reply(fill(TEXT.noImagesFoundFor2, { query: query }));
    }

    await m.reply(fill(TEXT.keywordDownloadingImageS, { query: query, count: imageUrls.length }));
    const buffers = await downloadStickerPack(imageUrls, count);
    if (!buffers.length) {
      await sock.sendMessage(m.from, { react: { text: '❌', key: m.key } });
      return m.reply(TEXT.couldNotDownloadOr);
    }

    try {
      await sock.sendMessage(m.from, {
        stickers: buffers.map((data) => ({ data })),
        cover: buffers[0],
        name: packName(query),
        publisher: brand.name,
        description: fill(TEXT.packDescription, { query: query, count: buffers.length, plural: buffers.length === 1 ? '' : 's' }),
      }, { quoted: m });
      await sock.sendMessage(m.from, { react: { text: '✅', key: m.key } });
      const failed = imageUrls.length - buffers.length;
      const suffix = failed > 0 ? fill(TEXT.imageSCouldNot, { failed: failed }) : '';
      return m.reply(fill(TEXT.downloadedAndConvertedImage, { count: buffers.length, plural: buffers.length === 1 ? '' : 's', suffix: suffix }));
    } catch (error) {
      console.error('[STICKERSEARCH] Pack send error:', error);
      await sock.sendMessage(m.from, { react: { text: '❌', key: m.key } });
      return m.reply(fill(TEXT.failed, { error: error.message }));
    }
  },
};
