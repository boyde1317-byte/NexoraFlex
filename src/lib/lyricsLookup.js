/**
 * lyricsLookup.js — find a track's lyrics without trusting the channel name.
 *
 * The old lookup was one lyrics.ovh call with the title and artist exactly as
 * YouTube reported them. That fails on the most common shape in this bot's
 * searches: the title carries a promo tag ("Mockingbird (Lyrics)") and the
 * artist is the upload channel ("Rap World"), not the performer. The service
 * 404s, .np drops its lyric sheet, and the card loses the code block.
 *
 * So: parse "Artist - Title" out of the video title, strip promo tags, and
 * walk lrclib's catalogue by exact match first, then by search, then fall back
 * to lyrics.ovh. Every step is best effort; the caller still ships a card when
 * nothing is found.
 */

const LRCLIB_API = 'https://lrclib.net/api';
const USER_AGENT = 'NexoraMD/1.0 (+https://github.com/boyde1317-byte/NexoraFlex)';
const TIMEOUT_MS = 8000;

/** Promo tags YouTube uploaders staple onto the title. */
const PROMO_TAG = /\s*[([][^)\]]*(official|lyrics?|audio|video|visuali[sz]er|hd|hq|4k|8k|m\/v|mv|remaster(ed)?|live|version|edit|prod\.?)[^)\]]*[)\]]/gi;

/** Strip promo tags, a trailing dash and stray quotes from a video title. */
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

/**
 * Pull the performer out of a YouTube title.
 *
 * Handles the hyphen-minus, en dash and em dash separators uploaders actually
 * use, plus the "Artist | Title" shape. The left side only counts as an artist
 * when it is short enough to be one; "Some Very Long Channel Name - Title"
 * keeps its title intact and leaves the artist to the caller.
 *
 * @returns {{ artist: string|null, title: string }}
 */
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

async function request(path, params) {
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

/** Best entry for a search result list: title first, artist as the tiebreak. */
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

/**
 * Look lyrics up for a track.
 *
 * @param {{ title: string, artist?: string, album?: string, duration?: number }} track
 * @returns {Promise<string|null>} lyrics text, or null when nothing matched
 */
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
    const hit = await request('get', exact);
    const lyrics = plainOf(hit);
    if (lyrics) return lyrics;
  }

  // 2. search, each artist candidate, then the title alone
  const queries = [
    ...artists.map((name) => ({ q: `${cleanTitle} ${name}`, artist: name })),
    { q: cleanTitle, artist: '' },
  ];

  for (const { q, artist: wantArtist } of queries) {
    const list = await request('search', { q });
    const best = pickBest(list, { title: cleanTitle, artist: wantArtist });
    const lyrics = plainOf(best);
    if (lyrics) return lyrics;
  }

  // 3. the old service, as a last resort
  const fallback = await fromLyricsOvh(cleanArtist, cleanTitle);
  return fallback || null;
}

export default { lookupLyrics, parseTrack, cleanTrackTitle, pickBest };
