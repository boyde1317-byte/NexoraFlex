/**
 * animeApi.js — anime catalogue client (latest / search / genre / detail).
 *
 * Ported from the Nekopoi scraper shape: same exported surface (`latest`,
 * `search`, `category`, `get`), same `{ status, results }` contract, so a
 * caller written against the old module only changes its import. The source
 * underneath is AniList's public GraphQL API instead, and two things are
 * deliberately gone:
 *
 *   - the site. Nekopoi is an adult/pirate mirror, so nothing here touches it.
 *   - the `streams` and `downloads` fields. Those were pirate embed and
 *     file-host links; a catalogue API has no equivalent and this module does
 *     not go looking for one.
 *
 * Every query carries `isAdult: false` and the results are filtered on the
 * returned flag as well, so an adult entry cannot reach a reply even if the
 * upstream filter changes. Detail links point at MyAnimeList through the
 * `idMal` field, which keeps the `url` field meaning what it meant in the
 * module this was ported from.
 *
 * AniList allows ~90 requests/minute. Replies are cached for five minutes so a
 * chat full of people typing the same title costs one call.
 */

const ENDPOINT = 'https://graphql.anilist.co';
const HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
  'User-Agent': 'NexoraFlex/1.0 (+https://nexora.dev)',
};
const TIMEOUT_MS = 15000;
const CACHE_TTL_MS = 5 * 60 * 1000;

const cache = new Map(); // query key -> { value, ts }

/** Fields every list query asks for. */
const ITEM_FIELDS = `
  id
  idMal
  title { english romaji native }
  coverImage { large extraLarge }
  averageScore
  episodes
  seasonYear
  format
  status
  genres
  isAdult
  siteUrl
`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function post(gql, variables) {
  return fetch(ENDPOINT, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify({ query: gql, variables }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

async function query(key, gql, variables = {}) {
  const cached = cache.get(key);

  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return cached.value;

  let res = await post(gql, variables);

  // A busy chat can burn through the ~90/minute budget; one short retry rides
  // out the burst instead of failing the reply outright.
  if (res.status === 429) {
    await sleep(1500);
    res = await post(gql, variables);
  }

  if (!res.ok) {
    if (res.status === 404) throw new Error('Not found');
    throw new Error(res.status === 429 ? 'AniList is rate limiting, try again in a moment' : `AniList returned ${res.status}`);
  }

  const json = await res.json();

  if (json?.errors?.length) throw new Error(json.errors[0]?.message || 'AniList rejected the query');

  cache.set(key, { value: json, ts: Date.now() });

  return json;
}

/** AniList synopses carry <br> and <i>; WhatsApp wants plain text. */
export function stripHtml(text) {
  return String(text || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

/** One catalogue entry, in the item shape the ported module used. */
export function mapItem(entry) {
  return {
    id: entry?.idMal ?? entry?.id ?? null,
    title: entry?.title?.english || entry?.title?.romaji || entry?.title?.native || 'Untitled',
    url: entry?.idMal
      ? `https://myanimelist.net/anime/${entry.idMal}`
      : (entry?.siteUrl || null),
    thumb: entry?.coverImage?.large || entry?.coverImage?.extraLarge || null,
    date: entry?.seasonYear ? String(entry.seasonYear) : null,
    score: entry?.averageScore ? Number((entry.averageScore / 10).toFixed(1)) : null,
    episodes: entry?.episodes ?? null,
    type: entry?.format || null,
    status: entry?.status || null,
  };
}

function clean(list = []) {
  return list
    .filter((entry) => entry && entry.isAdult !== true)
    .map(mapItem);
}

/** Currently airing, most popular first. */
export async function latest(page = 1) {
  try {
    const gql = `query($page:Int) {
      Page(page: $page, perPage: 12) {
        media(type: ANIME, isAdult: false, status: RELEASING, sort: POPULARITY_DESC) { ${ITEM_FIELDS} }
      }
    }`;

    const json = await query(`latest:${page}`, gql, { page: Number(page) || 1 });

    return { status: true, results: clean(json?.data?.Page?.media) };
  } catch (err) {
    return { status: false, message: err.message, results: [] };
  }
}

/** Title search. */
export async function search(text, page = 1) {
  try {
    if (!text || !String(text).trim()) throw new Error('Search query cannot be empty');

    const gql = `query($search:String, $page:Int) {
      Page(page: $page, perPage: 10) {
        media(search: $search, type: ANIME, isAdult: false, sort: SEARCH_MATCH) { ${ITEM_FIELDS} }
      }
    }`;

    const json = await query(`search:${String(text).trim().toLowerCase()}:${page}`, gql, {
      search: String(text).trim(),
      page: Number(page) || 1,
    });

    return { status: true, results: clean(json?.data?.Page?.media) };
  } catch (err) {
    return { status: false, message: err.message, results: [] };
  }
}

/** Popular entries in a genre ("sports", "slice of life", ...). */
export async function category(genre = 'action', page = 1) {
  try {
    const name = String(genre || '').trim();

    if (!name) throw new Error('Genre cannot be empty');

    const gql = `query($genre:String, $page:Int) {
      Page(page: $page, perPage: 12) {
        media(genre: $genre, type: ANIME, isAdult: false, sort: POPULARITY_DESC) { ${ITEM_FIELDS} }
      }
    }`;

    const json = await query(`genre:${name.toLowerCase()}:${page}`, gql, { genre: name, page: Number(page) || 1 });
    const results = clean(json?.data?.Page?.media);

    if (!results.length) throw new Error(`No anime found for genre "${name}"`);

    return { status: true, category: name, results };
  } catch (err) {
    return { status: false, message: err.message, results: [] };
  }
}

/**
 * Reads a MAL id, an AniList id, or either site's url.
 *
 * `mode` matters: AniList ids and MAL ids are different number spaces, so a
 * bare number is tried as an AniList id first and only then as a MAL id. A url
 * says which one it is, and passing both at once makes Media() return null.
 *
 * @returns {{ id: number|null, idMal: number|null, mode: 'anilist'|'mal'|'either'|null }}
 */
export function parseId(input) {
  const raw = String(input ?? '').trim();
  const malFromUrl = raw.match(/myanimelist\.net\/anime\/(\d+)/i);
  const anilistFromUrl = raw.match(/anilist\.co\/anime\/(\d+)/i);
  const digits = raw.match(/^\d+$/)?.[0];

  if (malFromUrl) return { id: null, idMal: Number(malFromUrl[1]), mode: 'mal' };
  if (anilistFromUrl) return { id: Number(anilistFromUrl[1]), idMal: null, mode: 'anilist' };
  if (digits) return { id: Number(digits), idMal: null, mode: 'either' };

  return { id: null, idMal: null, mode: null };
}

const DETAIL_FIELDS = `
  id
  idMal
  title { english romaji native }
  coverImage { large extraLarge }
  bannerImage
  description
  genres
  studios(isMain: true) { nodes { name } }
  averageScore
  popularity
  episodes
  duration
  status
  season
  seasonYear
  format
  isAdult
  siteUrl
  trailer { id site }
`;

/** Full detail for one entry. */
export async function get(input) {
  try {
    const parsed = parseId(input);

    if (!parsed.id && !parsed.idMal) throw new Error('Give a MAL id, an AniList id, or a link to either');

    // AniList id and MAL id are different number spaces, and a null argument is
    // treated as a filter rather than "unset": Media(id: 21, idMal: null) comes
    // back as Not Found. So each attempt sends exactly one of them.
    const byAniListId = `query($id:Int) {
      Media(id: $id, type: ANIME) { ${DETAIL_FIELDS} }
    }`;
    const byMalId = `query($idMal:Int) {
      Media(idMal: $idMal, type: ANIME) { ${DETAIL_FIELDS} }
    }`;

    const attempts = parsed.mode === 'mal'
      ? [{ key: `mal:${parsed.idMal}`, gql: byMalId, vars: { idMal: parsed.idMal } }]
      : parsed.mode === 'anilist'
        ? [{ key: `anilist:${parsed.id}`, gql: byAniListId, vars: { id: parsed.id } }]
        : [
            { key: `anilist:${parsed.id}`, gql: byAniListId, vars: { id: parsed.id } },
            { key: `mal:${parsed.id}`, gql: byMalId, vars: { idMal: parsed.id } },
          ];

    let entry = null;

    for (const attempt of attempts) {
      let json = null;

      try {
        json = await query(attempt.key, attempt.gql, attempt.vars);
      } catch (err) {
        // "Not Found" is an expected miss while walking the attempts; a rate
        // limit or a network failure is not, and should surface as-is.
        if (!/not found/i.test(err.message)) throw err;
      }

      if (json?.data?.Media) {
        entry = json.data.Media;
        break;
      }
    }

    if (!entry) throw new Error('No anime found for that id');
    if (entry.isAdult) throw new Error('That entry is adult-rated and is not shown');

    const studios = (entry.studios?.nodes || []).map((s) => s.name);

    return {
      status: true,
      result: {
        id: entry.idMal ?? entry.id,
        title: entry.title?.english || entry.title?.romaji || entry.title?.native || 'Untitled',
        url: entry.idMal ? `https://myanimelist.net/anime/${entry.idMal}` : entry.siteUrl,
        thumb: entry.coverImage?.extraLarge || entry.coverImage?.large || null,
        description: stripHtml(entry.description) || 'No synopsis yet.',
        genres: entry.genres || [],
        studios,
        score: entry.averageScore ? Number((entry.averageScore / 10).toFixed(1)) : null,
        popularity: entry.popularity ?? null,
        episodes: entry.episodes ?? null,
        duration: entry.duration ?? null,
        status: entry.status || null,
        year: entry.seasonYear ?? null,
        season: entry.season || null,
        format: entry.format || null,
        trailer: entry.trailer?.site === 'youtube' && entry.trailer?.id
          ? `https://youtu.be/${entry.trailer.id}`
          : null,
      },
    };
  } catch (err) {
    return { status: false, message: err.message, result: null };
  }
}

export default { latest, search, category, get, parseId, mapItem, stripHtml };
