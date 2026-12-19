import sharp from 'sharp';
import { selectMenu } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Search and read manga/manhwa (MangaDex).',
  fetchError: 'Fetch error {status} {statusText}',
  imageFetchError: 'Image fetch error {status} {statusText}',
  thatTitleIsNo: 'That title is no longer available.',
  thePageServerRefused: 'The page server refused that chapter.',
  enterAMangaTitle: 'Enter a manga title.\n\nExample: `{prefix}shinigami solo leveling`',
  usage: 'Usage: `{prefix}shinigami detail <id>|<page>`',
  status: '📊 Status: *{detailStatus}*',
  year: '📅 Year: *{year}*',
  rating: '🔞 Rating: *{rating}*',
  author: '👤 Author: *{author}*',
  artist: '🎨 Artist: *{artist}*',
  tags: '🏷️ Tags: *{tags}*',
  synopsis: '📝 *Synopsis*:',
  noReadableChaptersTitle: 'No readable chapters',
  tryAnotherTitle: 'Try another title',
  prevPageTitle: '⬅️ Prev Page',
  pageLabel: 'Page {page}',
  nextPageTitle: '➡️ Next Page',
  chaptersPageSubtitle: '{detailStatus} • {total} chapters • Page {page}/{totalPages}',
  chapterListTitle: 'Chapter List',
  usage2: 'Usage: `{prefix}shinigami read <chapterId>`',
  fetching: '🔁 Fetching chapter pages...',
  thisChapterIsHosted: '📕 This chapter is hosted by the official publisher, so it cannot be sent as images:\n{externalUrl}',
  noReadablePagesFound: 'No readable pages found for this chapter.',
  pages: '📖 Pages 1–{count}{count2} ({quality})',
  stoppedAtOfPages: 'Stopped at {count} of {count2} pages to keep the chat sane.',
  thatChapterHasNo: 'That chapter has no hosted pages (it is published elsewhere). Try another chapter from the list.',
  notFound: '"{query}" not found on MangaDex.',
  searchResultsFound: '🔎 *Search Results* "{query}"\n{total} found',
  mangaSearchTitle: 'MANGA SEARCH',
  pageSubtitle: 'Page {page}/{totalPages}',
  resultsTitle: 'Results',
  chooseChapter: 'Choose a chapter',
  chooseManga: 'Choose a manga',
  officialSource: 'Official source • {language}',
};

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
  if (!res.ok) throw new Error(fill(TEXT.fetchError, { status: res.status, statusText: res.statusText }));
  return res.json();
}

async function getBuffer(url, { timeoutMs = 40000 } = {}) {
  const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(fill(TEXT.imageFetchError, { status: res.status, statusText: res.statusText }));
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
  if (!m) throw new Error(TEXT.thatTitleIsNo);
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
  if (data.result !== 'ok') throw new Error(TEXT.thePageServerRefused);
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
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const cmd = `${p}shinigami`;
    const text = args.join(' ').trim();
    if (!text) return await m.reply.error(fill(TEXT.enterAMangaTitle, { prefix: p }));
    const type = args[0]?.toLowerCase();

    
    if (type === 'detail') {
      const [id, pageRaw] = (args[1] || '').split('|');
      const page = Number(pageRaw) || 1;
      if (!id) return await m.reply.error(fill(TEXT.usage, { prefix: p }));

      try {
        const detail = await mangaDetail(id);
        const list = await chapterList(id, page);

        const detailText = [
          `📘 *${detail.title}*`,
          detail.altTitle && detail.altTitle !== '-' ? `🈶 ${detail.altTitle}` : null,
          '',
          fill(TEXT.status, { detailStatus: detail.status }),
          fill(TEXT.year, { year: detail.year }),
          fill(TEXT.rating, { rating: detail.rating }),
          '',
          fill(TEXT.author, { author: detail.author }),
          fill(TEXT.artist, { artist: detail.artist }),
          fill(TEXT.tags, { tags: detail.tags }),
          '',
          TEXT.synopsis,
          detail.description,
        ].filter((line) => line !== null).join('\n');

        const rows = list.chapters.map((c) => ({
          id: `${cmd} read ${c.id}`,
          title: `Chapter ${c.number}${c.title ? ` — ${c.title}` : ''}`.slice(0, 60),
          description: (c.externalUrl
            ? fill(TEXT.officialSource, { language: c.language.toUpperCase() })
            : `${c.pages} pages • ${c.language.toUpperCase()}${c.group ? ` • ${c.group}` : ''}`).slice(0, 72),
        }));
        if (!rows.length) rows.push({ id: `${cmd} ${detail.title}`, title: TEXT.noReadableChaptersTitle, description: TEXT.tryAnotherTitle });
        if (page > 1) rows.push({ id: `${cmd} detail ${id}|${page - 1}`, title: TEXT.prevPageTitle, description: fill(TEXT.pageLabel, { page: page - 1 }) });
        if (page < list.totalPages) rows.push({ id: `${cmd} detail ${id}|${page + 1}`, title: TEXT.nextPageTitle, description: fill(TEXT.pageLabel, { page: page + 1 }) });

        return await selectMenu(sock, m.from, {
          text: detailText,
          title: detail.title.slice(0, 60),
          subtitle: fill(TEXT.chaptersPageSubtitle, { detailStatus: detail.status, total: list.total, page: page, totalPages: list.totalPages }),
          thumbnail: detail.cover || undefined,
        }, '📖 Choose Chapter', [{ title: TEXT.chapterListTitle, rows }], [], { quoted: m });
      } catch (e) {
        return await m.reply.error(e.message);
      }
    }

    
    if (type === 'read') {
      const chapterId = args[1];
      if (!chapterId) return await m.reply.error(fill(TEXT.usage2, { prefix: p }));
      await m.reply(TEXT.fetching);
      try {
        const meta = await getJSON(`${BASE}/chapter/${chapterId}`);
        const externalUrl = meta?.data?.attributes?.externalUrl;
        if (externalUrl) {
          return await m.reply(fill(TEXT.thisChapterIsHosted, { externalUrl: externalUrl }));
        }
        const { pages, quality } = await chapterPages(chapterId);
        if (!pages.length) return await m.reply.error(TEXT.noReadablePagesFound);
        const send = pages.slice(0, MAX_PAGES);

        for (let i = 0; i < send.length; i++) {
          const raw = await getBuffer(send[i]);
          const image = await toSendable(raw);
          await sock.sendMessage(m.from, {
            image,
            mimetype: 'image/jpeg',
            ...(i === 0 ? { caption: fill(TEXT.pages, { count: send.length, count2: pages.length > send.length ? ` of ${pages.length}` : '', quality: quality }) } : {}),
          }, { quoted: m });
        }
        if (pages.length > send.length) {
          await m.reply(fill(TEXT.stoppedAtOfPages, { count: send.length, count2: pages.length }));
        }
        return;
      } catch (e) {
        const msg = /404/.test(e.message) ? TEXT.thatChapterHasNo : e.message;
        return await m.reply.error(msg);
      }
    }

    
    const [query, pageRaw] = text.split('|');
    const page = Number(pageRaw) || 1;
    let found;
    try {
      found = await searchManga(query.trim(), page);
    } catch (e) {
      return await m.reply.error(e.message);
    }
    if (!found.results.length) return await m.reply.error(fill(TEXT.notFound, { query: query.trim() }));

    const rows = found.results.map((r) => ({
      id: `${cmd} detail ${r.id}|1`,
      title: r.title.slice(0, 60),
      description: `${r.status || '-'}${r.year ? ` • ${r.year}` : ''}`,
    }));
    if (page > 1) rows.push({ id: `${cmd} ${query.trim()}|${page - 1}`, title: TEXT.prevPageTitle, description: fill(TEXT.pageLabel, { page: page - 1 }) });
    if (page < found.totalPages) rows.push({ id: `${cmd} ${query.trim()}|${page + 1}`, title: TEXT.nextPageTitle, description: fill(TEXT.pageLabel, { page: page + 1 }) });

    return await selectMenu(sock, m.from, {
      text: fill(TEXT.searchResultsFound, { query: query.trim(), total: found.total }),
      title: TEXT.mangaSearchTitle,
      subtitle: fill(TEXT.pageSubtitle, { page: page, totalPages: found.totalPages }),
    }, '📚 Choose Manga', [{ title: TEXT.resultsTitle, rows }], [], { quoted: m });
  },
};
