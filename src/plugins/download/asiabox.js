import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Search Asian dramas and download episodes from Asiabox.',
  notFound: 'Film not found: {slug}',
  asiaboxDramaScraperUse: '🎬 *ASIABOX DRAMA SCRAPER* 🎬\n\nUse these commands:\n*{prefix}{command} search [title]* - Search drama/film\n*{prefix}{command} detail [slug]* - Drama detail info\n*{prefix}{command} eps [slug] [number]* - Download the video directly\n',
  enterADramaTitle: 'Enter a drama title!',
  searching: '⏳ _Searching for drama on Asiabox..._',
  searchResults: '🔍 *SEARCH RESULTS:* "{query}"\n\n',
  searchResultLine: '{i}. *{sTitle}*\n 🆔 Slug: {slug}\n 🔗 Detail: *{prefix}{command} detail {slug}*\n\n',
  enterADramaSlug: 'Enter a drama slug! Example: *{prefix}{command} detail the-judge-from-hell*',
  gettingDramaDetails: '⏳ _Getting drama details..._',
  dramaDetail: '🎬 *DETAIL DRAMA* 🎬\n\n📌 *Title:* {filmTitle}\n🎭 *Genre:* {genres}\n📺 *Total Episodes:* {totalEpisode}\n\n💡 *How to download:*\nType *{prefix}{command} eps {slug} 1*\n',
  wrongFormatUseEps: 'Wrong format! Use: *{prefix}{command} eps [slug] [number]*',
  gettingEpisodeLink: '⏳ _Getting episode {epsNum} link..._',
  streamingOnly: 'Streaming format video (.m3u8) can\'t be sent directly to WhatsApp.\n\nPlease watch manually via this link:\n{video}{result}',
  thisEpisodeIsAbout: 'This episode is about {declaredSize} MB — too large to send over WhatsApp.\n\nDownload it here instead:\n{video}{result}',
  mp4LinkFoundDownloading: '🚀 _MP4 link found! Downloading and sending the video..._',
  failed: 'Download failed (HTTP {vidResStatus}).',
  thisEpisodeIsMb: 'This episode is {sizeMb} MB — too large to send over WhatsApp.\n\nDownload it here instead:\n{video}',
  episode: '🎬 *{slug}* - Episode {epsNum}',
  failed2: 'Failed to send the video because it is too large.\n\nDownload manually:\n{video}',
  anErrorOccurred: 'An error occurred: {error}',
};

const BASE = 'https://asiaboxdrama.com';
// Site URL locale segment (asiaboxdrama.com serves its pages under /id/).
const LANG = 'id';
const UA = 'Mozilla/5.0 (Linux; Android 13; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
// Videos over this size are linked, not sent as files.
const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // ~100 MB

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, cookie) {
  let err;
  for (let i = 0; i < 3; i++) {
    try {
      const headers = { 'user-agent': UA, accept: 'text/html,application/xhtml+xml', 'accept-language': 'id-ID,id;q=0.9' };
      if (cookie) headers.cookie = cookie;
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
      return await res.text();
    } catch (e) {
      err = e;
      await sleep(1000 * (i + 1));
    }
  }
  throw err;
}

function flight(html) {
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let out = '';
  let m;
  while ((m = re.exec(html))) { try { out += JSON.parse(`"${m[1]}"`); } catch (_) {} }
  return out;
}

function grab(text, key) {
  const res = [];
  const needle = `"${key}":`;
  let i = text.indexOf(needle);
  while (i !== -1) {
    const s = i + needle.length;
    const open = text[s];
    if (open === '[' || open === '{') {
      const close = open === '[' ? ']' : '}';
      let depth = 0;
      let inStr = false;
      let esc = false;
      let j = s;
      for (; j < text.length; j++) {
        const c = text[j];
        if (inStr) {
          if (esc) esc = false;
          else if (c === '\\') esc = true;
          else if (c === '"') inStr = false;
          continue;
        }
        if (c === '"') inStr = true;
        else if (c === open) depth++;
        else if (c === close && --depth === 0) break;
      }
      try { res.push(JSON.parse(text.slice(s, j + 1))); } catch (_) {}
    }
    i = text.indexOf(needle, i + needle.length);
  }
  return res;
}

function uniq(arr) {
  const map = new Map();
  for (const x of arr) {
    const k = x && (x.id || x.slug);
    if (k && !map.has(k)) map.set(k, x);
  }
  return [...map.values()];
}

const item = (e) => ({
  id: e.id, title: e.title, slug: e.slug, image: e.image, episodes: e.episodes_count,
  views: e.views, genres: (e.tags || []).map((t) => t.name), description: e.description,
  url: `${BASE}/${LANG}/movie/${e.slug}`, created_at: e.created_at, updated_at: e.updated_at,
});

const watchUrl = (slug, n) => `${BASE}/${LANG}/watch/${slug}/episode/${n}`;

function fromHtml(html) {
  const seen = new Set();
  const out = [];
  for (const m of html.matchAll(/href="\/id\/(?:movie|episode-list)\/([a-z0-9-]+)"/g)) {
    if (seen.has(m[1])) continue;
    seen.add(m[1]);
    out.push({ slug: m[1], url: `${BASE}/${LANG}/movie/${m[1]}` });
  }
  return out;
}

function collect(text) {
  const keys = ['movies', 'films', 'dramas', 'items', 'list', 'results', 'data'];
  let out = [];
  for (const k of keys) {
    for (const v of grab(text, k)) {
      if (Array.isArray(v)) out.push(...v);
      else if (v && Array.isArray(v.data)) out.push(...v.data);
      else if (v && v.id && v.slug) out.push(v);
    }
  }
  return uniq(out.filter((o) => o && o.slug));
}

async function listing(url) {
  const html = await get(url);
  const text = flight(html);
  let data = collect(text).map(item);
  if (!data.length) data = fromHtml(html).map((o) => ({ slug: o.slug, title: o.slug, url: o.url }));
  return {
    source: url,
    pagination: grab(text, 'pagination').find((p) => p && (p.page || p.total)) || null,
    total_item: data.length,
    data,
  };
}

function findFilm(text, slug) {
  for (const key of ['film', 'datafilm', 'data', 'entries']) {
    for (const v of grab(text, key)) {
      const hit = (Array.isArray(v) ? v : [v]).find((o) => o && o.slug === slug && o.title);
      if (hit) return hit;
    }
  }
  return null;
}

function findEpisodes(text) {
  const all = grab(text, 'episodes').filter(Array.isArray);
  return all.sort((a, b) => b.length - a.length)[0] || [];
}

async function detail(slug) {
  const text = flight(await get(`${BASE}/${LANG}/movie/${slug}`));
  const film = findFilm(text, slug);
  if (!film) throw new Error(fill(TEXT.notFound, { slug: slug }));
  let eps = findEpisodes(text);
  if (!eps.length) {
    const t2 = flight(await get(`${BASE}/${LANG}/episode-list/${slug}`));
    eps = findEpisodes(t2);
  }
  return {
    film: item(film),
    total_episode: eps.length,
    episodes: eps.map((e) => ({ ...e, watch_url: watchUrl(slug, e.number) })),
  };
}

async function episode(slug, num, id) {
  const cookie = id ? `movie=${encodeURIComponent(JSON.stringify({ id, slug }))}` : undefined;
  const text = flight(await get(watchUrl(slug, num), cookie));
  const cur = grab(text, 'currentEpisode')[0] || findEpisodes(text).find((e) => String(e.number) === String(num)) || null;
  const files = cur ? [] : [...new Set(text.match(/https?:\/\/[^"\\\s]+?\.(?:mp4|m3u8|vtt|srt|ass)[^"\\\s]*/gi) || [])];
  const direct = cur ? null : (text.match(/"video":"([^"]+)"/) || [])[1];
  const video = (cur && cur.video) || direct || files.find((u) => /\.(mp4|m3u8)/i.test(u)) || null;
  const subtitle = (cur && (cur.subtitle || cur.subtitle_url || cur.sub)) || files.find((u) => /\.(vtt|srt|ass)/i.test(u)) || null;
  return { number: Number(num), watch_url: watchUrl(slug, num), video, subtitle, detail: cur };
}

async function probeVideoSize(url) {
  try {
    const res = await fetch(url, { method: 'HEAD', headers: { 'user-agent': UA }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return 0;
    return Number(res.headers.get('content-length') || 0);
  } catch (_) {
    return 0;
  }
}

export default {
  name: 'asiabox',
  aliases: ['abox', 'drama'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const command = 'asiabox';
    const subCmd = args[0] ? args[0].toLowerCase() : '';
    const query = args.slice(1).join(' ');

    if (!subCmd) {
      return await m.reply(
        fill(TEXT.asiaboxDramaScraperUse, { prefix: p, command: command }),
      );
    }

    try {
      if (subCmd === 'search' || subCmd === 's') {
        if (!query) return await m.reply(TEXT.enterADramaTitle);
        await m.reply(TEXT.searching);
        const q = new URLSearchParams({ drama: query, page: '1' });
        const res = await listing(`${BASE}/${LANG}/search?${q.toString()}`);
        if (!res.data || !res.data.length) return await m.reply(fill(strings.common.notFoundThing, { thing: 'Drama' }));
        let text = fill(TEXT.searchResults, { query: query });
        res.data.slice(0, 8).forEach((s, i) => {
          text += fill(TEXT.searchResultLine, { i: i + 1, sTitle: s.title, slug: s.slug, prefix: p, command: command });
        });
        if (res.data[0].image) {
          await sock.sendMessage(m.from, { image: { url: res.data[0].image }, caption: text }, { quoted: m });
        } else {
          await m.reply(text);
        }
      } else if (subCmd === 'detail' || subCmd === 'd') {
        if (!query) return await m.reply(fill(TEXT.enterADramaSlug, { prefix: p, command: command }));
        await m.reply(TEXT.gettingDramaDetails);
        const res = await detail(query);
        const film = res.film;
        const text = fill(TEXT.dramaDetail, { filmTitle: film.title, genres: film.genres ? film.genres.join(', ') : '-', totalEpisode: res.total_episode, prefix: p, command: command, slug: film.slug });
        if (film.image) {
          await sock.sendMessage(m.from, { image: { url: film.image }, caption: text }, { quoted: m });
        } else {
          await m.reply(text);
        }
      } else if (subCmd === 'eps' || subCmd === 'e') {
        const slug = args[1];
        const epsNum = args[2];
        if (!slug || !epsNum) return await m.reply(fill(TEXT.wrongFormatUseEps, { prefix: p, command: command }));

        await m.reply(fill(TEXT.gettingEpisodeLink, { epsNum: epsNum }));
        let id;
        try { id = (await detail(slug)).film.id; } catch (_) {}
        const res = await episode(slug, epsNum, id);

        if (!res.video) return await m.reply(fill(strings.common.notFoundThing, { thing: 'Video link' }));

        if (res.video.includes('.m3u8')) {
          return await m.reply(
            fill(TEXT.streamingOnly, { video: res.video, result: (res.subtitle ? `\n\n📝 *Subtitle:* ${res.subtitle}` : '') }),
          );
        }

        // Size guard: over ~100 MB, send the link instead of the file.
        const declaredSize = await probeVideoSize(res.video);
        if (declaredSize > MAX_VIDEO_BYTES) {
          return await m.reply(
            fill(TEXT.thisEpisodeIsAbout, { declaredSize: (declaredSize / 1024 / 1024).toFixed(0), video: res.video, result: (res.subtitle ? `\n\n📝 *Subtitle:* ${res.subtitle}` : '') }),
          );
        }

        await m.reply(TEXT.mp4LinkFoundDownloading);

        try {
          const vidRes = await fetch(res.video, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(300000) });
          if (!vidRes.ok) throw new Error(fill(TEXT.failed, { vidResStatus: vidRes.status }));
          const vidBuffer = Buffer.from(await vidRes.arrayBuffer());
          if (vidBuffer.length > MAX_VIDEO_BYTES) {
            return await m.reply(
              fill(TEXT.thisEpisodeIsMb, { sizeMb: (vidBuffer.length / 1024 / 1024).toFixed(0), video: res.video }),
            );
          }

          await sock.sendMessage(m.from, {
            document: vidBuffer,
            mimetype: 'video/mp4',
            fileName: `${slug}-Eps-${epsNum}.mp4`,
            caption: fill(TEXT.episode, { slug: slug, epsNum: epsNum }),
          }, { quoted: m });
        } catch (err) {
          await m.reply(fill(TEXT.failed2, { video: res.video }));
        }
      }
    } catch (error) {
      console.error('[AsiaBox Error]:', error);
      await m.reply(fill(TEXT.anErrorOccurred, { error: error.message }));
    }
  },
};
