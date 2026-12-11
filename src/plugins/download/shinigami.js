/**
 * shinigami.js — .shinigami <title> — search and read manga/manhwa.
 *
 * The old backend (api.shngm.io) started answering 502 on every path, root
 * included, so the command could never recover by retrying. This runs on
 * MangaDex's public API instead: keyless, documented, and it covers manga and
 * manhwa with search, chapter feeds and page images.
 *
 * Sub-commands (unchanged UX):
 *   .shinigami <title>            search (add |<page> to page)
 *   .shinigami detail <id>|<page> title card + chapter picker
 *   .shinigami read <chapterId>   send the chapter pages as images
 *
 * Notes that matter:
 *   - Chapters with `pages: 0` or an `externalUrl` are licensed/external and
 *     carry no images, so they are filtered out of the picker rather than
 *     offered and then failing on read.
 *   - The feed is asked for English first and falls back to every language when
 *     a title has no English release.
 *   - Pages come from the at-home server; data-saver images are used when
 *     present, then downscaled with sharp, because a raw page can be a 5MB
 *     800x9691 strip and 15 of those would be absurd to send.
 */
import sharp from 'sharp';
import { selectMenu } from '../../lib/interactiveKit.js';

const BASE = 'https://api.mangadex.org';
const UPLOADS = 'https://uploads.mangadex.org';
const UA = 'NexoraBot/1.0 (WhatsApp bot)';
const SEARCH_PAGE_SIZE = 15;
const CHAPTER_PAGE_SIZE = 10;
const MAX_PAGES = 15;
const MAX_IMAGE_WIDTH = 900;

const CONTENT_RATINGS = ['safe', 'suggestive'];

async function getJSON(url, { timeoutMs = 20000 } = {}) {
  const res = await fetch(url, {
    headers: { 'user-agent': UA, accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Fetch error ${res.status} ${res.statusText}`);
  return res.json();
}

async function getBuffer(url, { timeoutMs = 40000 } = {}) {
  const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`Image fetch error ${res.status} ${res.statusText}`);
  return Buffer.from(await res.arrayBuffer());
}

/** MangaDex keeps titles as a language map; prefer English, else the first. */
export const pickTitle = (title = {}) => title.en || title['ja-ro'] || Object.values(title)[0] || 'Untitled';

const qs = (params) => {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) value.forEach((v) => sp.append(key, String(v)));
    else sp.append(key, String(value));
  }
  return sp.toString();
};

const coverUrlOf = (manga) => {
  const rel = (manga.relationships || []).find((r) => r.type === 'cover_art' && r.attributes?.fileName);
  return rel ? `${UPLOADS}/covers/${manga.id}/${rel.attributes.fileName}.256.jpg` : null;
};

const namesOf = (manga, type) => (manga.relationships || [])
  .filter((r) => r.type === type && r.attributes?.name)
  .map((r) => r.attributes.name)
  .join(', ') || '-';

/** Search titles. Returns the raw MangaDex collection trimmed to what the card uses. */
export async function searchManga(query, page = 1) {
  const data = await getJSON(`${BASE}/manga?${qs({
    title: query,
    limit: SEARCH_PAGE_SIZE,
    offset: (Math.max(1, page) - 1) * SEARCH_PAGE_SIZE,
    'includes[]': ['cover_art'],
    'contentRating[]': CONTENT_RATINGS,
    'order[relevance]': 'desc',
  })}`);

  const results = (data.data || []).map((m) => ({
    id: m.id,
    title: pickTitle(m.attributes?.title),
    status: m.attributes?.status,
    year: m.attributes?.year,
    cover: coverUrlOf(m),
  }));
  const total = data.total || 0;
  return { results, total, totalPages: Math.max(1, Math.ceil(total / SEARCH_PAGE_SIZE)) };
}

/** One title: metadata plus the relationships the card shows. */
export async function mangaDetail(id) {
  const data = await getJSON(`${BASE}/manga/${id}?${qs({ 'includes[]': ['cover_art', 'author', 'artist'] })}`);
  const m = data.data;
  if (!m) throw new Error('That title is no longer available.');
  const a = m.attributes || {};
  return {
    id: m.id,
    title: pickTitle(a.title),
    altTitle: pickTitle(a.altTitles?.find((t) => t.en) || a.altTitles?.[0] || {}) || '-',
    description: (a.description?.en || Object.values(a.description || {})[0] || '-').slice(0, 900),
    status: a.status || '-',
    year: a.year || '-',
    rating: a.contentRating || '-',
    tags: (a.tags || []).map((t) => t.attributes?.name?.en).filter(Boolean).slice(0, 8).join(', ') || '-',
    author: namesOf(m, 'author'),
    artist: namesOf(m, 'artist'),
    cover: coverUrlOf(m),
  };
}

/**
 * Chapter list for a title. English first; when a title has no English release
 * the same query runs unfiltered. Chapters with no pages (licensed/external)
 * are dropped, and duplicate chapter numbers keep their first entry.
 */
export async function chapterList(id, page = 1, { limit = CHAPTER_PAGE_SIZE, window = 100 } = {}) {
  // One wide read, then page in memory. Paging the feed directly was wrong for
  // long series: the first ten rows of a title can be entirely official chapters
  // that have no pages here, so the picker looked broken even though readable
  // chapters existed further down the same list.
  const fetchFeed = (lang) => getJSON(`${BASE}/manga/${id}/feed?${qs({
    limit: window,
    offset: 0,
    'order[chapter]': 'asc',
    'includes[]': ['scanlation_group'],
    ...(lang ? { 'translatedLanguage[]': [lang] } : {}),
  })}`);

  // English first, but only when English actually has readable chapters: a
  // title whose English feed is entirely official (Webnovel/MangaPlus) would
  // otherwise fill the picker with rows that cannot be opened here while the
  // scanlated chapters sit in other languages.
  const hasHosted = (d) => (d.data || []).some((c) => (c.attributes?.pages || 0) > 0 && !c.attributes?.externalUrl);
  let data = await fetchFeed('en');
  if (!hasHosted(data)) {
    const everything = await fetchFeed(null);
    if (hasHosted(everything) || !data.total) data = everything;
  }

  const rank = (c) => (c.externalUrl ? 1 : 0);
  const all = (data.data || [])
    .map((c) => ({
      id: c.id,
      number: c.attributes?.chapter || '?',
      title: c.attributes?.title || '',
      pages: c.attributes?.pages || 0,
      language: c.attributes?.translatedLanguage || '-',
      externalUrl: c.attributes?.externalUrl || null,
      group: (c.relationships || []).find((r) => r.type === 'scanlation_group')?.attributes?.name || '',
    }))
    .sort((a, b) => rank(a) - rank(b) || (Number(a.number) || 0) - (Number(b.number) || 0));

  const total = all.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const chapters = all.slice((Math.max(1, page) - 1) * limit, Math.max(1, page) * limit);
  return { chapters, total, totalPages };
}

/**
 * Page image URLs for a chapter. data-saver is preferred: it is the same scan at
 * a smaller size, which matters when a single full-quality page can be 5MB.
 */
export async function chapterPages(chapterId) {
  const data = await getJSON(`${BASE}/at-home/server/${chapterId}`);
  if (data.result !== 'ok') throw new Error('The page server refused that chapter.');
  const { baseUrl, chapter } = data;
  const quality = chapter.dataSaver?.length ? 'data-saver' : 'data';
  const files = quality === 'data-saver' ? chapter.dataSaver : chapter.data;
  return {
    pages: (files || []).map((file) => `${baseUrl}/${quality}/${chapter.hash}/${file}`),
    quality,
  };
}

/** Shrink a page before sending: long strips otherwise arrive enormous. */
async function toSendable(buffer) {
  // Re-encoding a page that is already small can make it BIGGER (a 72KB PNG
  // came back as 111KB JPEG), so only touch what actually needs shrinking.
  try {
    const image = sharp(buffer).rotate();
    const meta = await image.metadata();
    const alreadySmall = meta.width && meta.width <= MAX_IMAGE_WIDTH && buffer.length <= 500 * 1024;
    if (alreadySmall) return buffer;
    const resized = meta.width && meta.width > MAX_IMAGE_WIDTH ? image.resize({ width: MAX_IMAGE_WIDTH }) : image;
    return await resized.jpeg({ quality: 82 }).toBuffer();
  } catch {
    return buffer;
  }
}

export default {
  name: 'shinigami',
  aliases: ['mangadex'],
  category: 'download',
  description: 'Search and read manga/manhwa (MangaDex). Usage: .shinigami <title>',
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const cmd = `${p}shinigami`;
    const text = args.join(' ').trim();
    if (!text) return await m.reply.error(`Enter a manga title.\n\nExample: \`${p}shinigami solo leveling\``);
    const type = args[0]?.toLowerCase();

    // ── Detail view: title card + chapter picker ──
    if (type === 'detail') {
      const [id, pageRaw] = (args[1] || '').split('|');
      const page = Number(pageRaw) || 1;
      if (!id) return await m.reply.error(`Usage: \`${p}shinigami detail <id>|<page>\``);

      try {
        const detail = await mangaDetail(id);
        const list = await chapterList(id, page);

        const detailText = [
          `📘 *${detail.title}*`,
          detail.altTitle && detail.altTitle !== '-' ? `🈶 ${detail.altTitle}` : null,
          '',
          `📊 Status: *${detail.status}*`,
          `📅 Year: *${detail.year}*`,
          `🔞 Rating: *${detail.rating}*`,
          '',
          `👤 Author: *${detail.author}*`,
          `🎨 Artist: *${detail.artist}*`,
          `🏷️ Tags: *${detail.tags}*`,
          '',
          '📝 *Synopsis*:',
          detail.description,
        ].filter((line) => line !== null).join('\n');

        const rows = list.chapters.map((c) => ({
          id: `${cmd} read ${c.id}`,
          title: `Chapter ${c.number}${c.title ? ` — ${c.title}` : ''}`.slice(0, 60),
          description: (c.externalUrl
            ? `Official source • ${c.language.toUpperCase()}`
            : `${c.pages} pages • ${c.language.toUpperCase()}${c.group ? ` • ${c.group}` : ''}`).slice(0, 72),
        }));
        if (!rows.length) rows.push({ id: `${cmd} ${detail.title}`, title: 'No readable chapters', description: 'Try another title' });
        if (page > 1) rows.push({ id: `${cmd} detail ${id}|${page - 1}`, title: '⬅️ Prev Page', description: `Page ${page - 1}` });
        if (page < list.totalPages) rows.push({ id: `${cmd} detail ${id}|${page + 1}`, title: '➡️ Next Page', description: `Page ${page + 1}` });

        return await selectMenu(sock, m.from, {
          text: detailText,
          title: detail.title.slice(0, 60),
          subtitle: `${detail.status} • ${list.total} chapters • Page ${page}/${list.totalPages}`,
          thumbnail: detail.cover || undefined,
        }, '📖 Choose Chapter', [{ title: 'Chapter List', rows }], [], { quoted: m });
      } catch (e) {
        return await m.reply.error(e.message);
      }
    }

    // ── Read a chapter: pages as images ──
    if (type === 'read') {
      const chapterId = args[1];
      if (!chapterId) return await m.reply.error(`Usage: \`${p}shinigami read <chapterId>\``);
      await m.reply('🔁 Fetching chapter pages...');
      try {
        const meta = await getJSON(`${BASE}/chapter/${chapterId}`);
        const externalUrl = meta?.data?.attributes?.externalUrl;
        if (externalUrl) {
          return await m.reply(`📕 This chapter is hosted by the official publisher, so it cannot be sent as images:\n${externalUrl}`);
        }
        const { pages, quality } = await chapterPages(chapterId);
        if (!pages.length) return await m.reply.error('No readable pages found for this chapter.');
        const send = pages.slice(0, MAX_PAGES);

        for (let i = 0; i < send.length; i++) {
          const raw = await getBuffer(send[i]);
          const image = await toSendable(raw);
          await sock.sendMessage(m.from, {
            image,
            mimetype: 'image/jpeg',
            ...(i === 0 ? { caption: `📖 Pages 1–${send.length}${pages.length > send.length ? ` of ${pages.length}` : ''} (${quality})` } : {}),
          }, { quoted: m });
        }
        if (pages.length > send.length) {
          await m.reply(`Stopped at ${send.length} of ${pages.length} pages to keep the chat sane.`);
        }
        return;
      } catch (e) {
        const msg = /404/.test(e.message)
          ? 'That chapter has no hosted pages (it is published elsewhere). Try another chapter from the list.'
          : e.message;
        return await m.reply.error(msg);
      }
    }

    // ── Search ──
    const [query, pageRaw] = text.split('|');
    const page = Number(pageRaw) || 1;
    let found;
    try {
      found = await searchManga(query.trim(), page);
    } catch (e) {
      return await m.reply.error(e.message);
    }
    if (!found.results.length) return await m.reply.error(`"${query.trim()}" not found on MangaDex.`);

    const rows = found.results.map((r) => ({
      id: `${cmd} detail ${r.id}|1`,
      title: r.title.slice(0, 60),
      description: `${r.status || '-'}${r.year ? ` • ${r.year}` : ''}`,
    }));
    if (page > 1) rows.push({ id: `${cmd} ${query.trim()}|${page - 1}`, title: '⬅️ Prev Page', description: `Page ${page - 1}` });
    if (page < found.totalPages) rows.push({ id: `${cmd} ${query.trim()}|${page + 1}`, title: '➡️ Next Page', description: `Page ${page + 1}` });

    return await selectMenu(sock, m.from, {
      text: `🔎 *Search Results* "${query.trim()}"\n${found.total} found`,
      title: 'MANGA SEARCH',
      subtitle: `Page ${page}/${found.totalPages}`,
    }, '📚 Choose Manga', [{ title: 'Results', rows }], [], { quoted: m });
  },
};
