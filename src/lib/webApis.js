// --- jakyApi ---

const BASE_URL = (process.env.JAKY_API_URL || 'https://api.jaky.dev').replace(/\/$/, '');

export function jakyKey() {
  return process.env.JAKY_API_KEY || '';
}

async function jakyRequest(method, path, body = null, timeoutMs = 180000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(BASE_URL + path, {
      method,
      headers: {
        'x-jaky-key': jakyKey(),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (_) {
      data = { status: false, msg: text.slice(0, 300) };
    }
    return { ok: res.ok && data?.status !== false, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, data: { status: false, msg: err.name === 'AbortError' ? 'Request timed out.' : (err.message || 'network error') } };
  } finally {
    clearTimeout(timer);
  }
}

export const jaky = {
  hasKey: () => !!jakyKey(),

  get: (path, timeoutMs = 60000) => jakyRequest('GET', path, null, timeoutMs),

  post: (path, body = {}, timeoutMs = 180000) => jakyRequest('POST', path, body, timeoutMs),

  async download(url, timeoutMs = 120000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    } catch (_) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  },

  async uploadMedia(buffer, filename = 'media.jpg') {
    try {
      const form = new FormData();
      form.append('files[]', new Blob([buffer]), filename);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 90000);
      try {
        const res = await fetch('https://uguu.se/upload', {
          method: 'POST',
          body: form,
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        const text = await res.text();
        let parsed;
        try {
          parsed = JSON.parse(text);
        } catch (_) {
          parsed = null;
        }
        const url = parsed?.files?.[0]?.url
          || (typeof parsed?.url === 'string' ? parsed.url : null)
          || (/^https?:\/\//.test(text.trim()) ? text.trim() : null);
        return url ? { ok: true, url } : { ok: false, error: 'upload failed' };
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      return { ok: false, error: err.message || 'upload failed' };
    }
  },
};

// --- lyricsLookup ---

const LRCLIB_API = 'https://lrclib.net/api';
const USER_AGENT = 'NexoraMD/1.0 (+https://github.com/boyde1317-byte/NexoraFlex)';
const TIMEOUT_MS = 8000;

const PROMO_TAG = /\s*[([][^)\]]*(official|lyrics?|audio|video|visuali[sz]er|hd|hq|4k|8k|m\/v|mv|remaster(ed)?|live|version|edit|prod\.?)[^)\]]*[)\]]/gi;

export function cleanTrackTitle(value) {
  const raw = String(value || '').trim();
  const stripped = raw
    .replace(PROMO_TAG, '')
    // "Mockingbird | Lyrics" and "Mockingbird - Official Audio": the tail names
    // the upload, not the song.
    .replace(/\s*[|]\s*(official\s*)?(lyrics?|audio|video|visuali[sz]er|hd|hq|4k|8k|m\/v|mv|remaster(ed)?|live)\b.*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\s\-–—|]+$/, '')
    .trim();
  return stripped || raw;
}

export function parseTrack(rawTitle) {
  const raw = String(rawTitle || '').trim();
  if (!raw) return { artist: null, title: '' };

  const parts = raw.split(/\s+[-–—]\s+|\s*\|\s*/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const [left, ...rest] = parts;
    const right = rest.join(' - ').trim();
    if (left.length <= 40 && right.length >= 2) {
      return { artist: left, title: right };
    }
  }
  return { artist: null, title: raw };
}

const tidy = (text) => String(text || '')
  .replace(/\r/g, '')
  .replace(/```/g, "'''")
  .replace(/\n{3,}/g, '\n\n')
  .trim();

const plainOf = (entry) => tidy(entry?.plainLyrics
  || String(entry?.syncedLyrics || '').replace(/^\[[\d:.]+\]\s?/gm, ''));

const norm = (value) => String(value || '')
  .toLowerCase()
  .replace(/\([^)]*\)/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

async function lyricsRequest(path, params) {
  try {
    const url = `${LRCLIB_API}/${path}?${new URLSearchParams(params)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function pickBest(entries, { title, artist }) {
  if (!Array.isArray(entries) || !entries.length) return null;
  const wantTitle = norm(cleanTrackTitle(title));
  const wantArtist = norm(artist);

  const scored = entries.map((entry) => {
    const entryTitle = norm(entry?.trackName);
    const entryArtist = norm(entry?.artistName);
    let score = 0;
    if (entryTitle === wantTitle) score += 4;
    else if (wantTitle && (entryTitle.includes(wantTitle) || wantTitle.includes(entryTitle))) score += 2;
    if (wantArtist && entryArtist === wantArtist) score += 3;
    else if (wantArtist && (entryArtist.includes(wantArtist) || wantArtist.includes(entryArtist))) score += 1;
    if (plainOf(entry)) score += 1;
    return { entry, score };
  }).sort((a, b) => b.score - a.score);

  return scored[0]?.score > 0 ? scored[0].entry : null;
}

async function fromLyricsOvh(artist, title) {
  if (!artist || !title) return '';
  try {
    const res = await fetch(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`,
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    if (!res.ok) return '';
    const data = await res.json();
    return tidy(data?.lyrics || '');
  } catch {
    return '';
  }
}

export async function lookupLyrics({ title, artist = '', album = '', duration = 0 } = {}) {
  const parsed = parseTrack(title);
  const cleanTitle = cleanTrackTitle(parsed.title || title);
  const cleanArtist = String(artist || parsed.artist || '').trim();
  if (!cleanTitle) return null;

  // The artist from the title is the better guess; the caller's artist is often
  // the upload channel ("Rap World" for an Eminem video). Both get a turn.
  const artists = [...new Set([parsed.artist, cleanArtist].filter(Boolean).map((a) => String(a).trim()))];

  // 1. exact match, artist included
  for (const name of artists) {
    const exact = { track_name: cleanTitle, artist_name: name };
    if (album) exact.album_name = album;
    if (duration > 0) exact.duration = Math.round(duration);
    const hit = await lyricsRequest('get', exact);
    const lyrics = plainOf(hit);
    if (lyrics) return lyrics;
  }

  // 2. search, each artist candidate, then the title alone
  const queries = [
    ...artists.map((name) => ({ q: `${cleanTitle} ${name}`, artist: name })),
    { q: cleanTitle, artist: '' },
  ];

  for (const { q, artist: wantArtist } of queries) {
    const list = await lyricsRequest('search', { q });
    const best = pickBest(list, { title: cleanTitle, artist: wantArtist });
    const lyrics = plainOf(best);
    if (lyrics) return lyrics;
  }

  // 3. the old service, as a last resort
  const fallback = await fromLyricsOvh(cleanArtist, cleanTitle);
  return fallback || null;
}
