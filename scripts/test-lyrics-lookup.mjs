/**
 * test-lyrics-lookup.mjs — the lyric sheet that .np's code block depends on.
 *
 * The failure this covers: the card rendered title, art and player but no
 * "🎶 Lyrics" sheet, because the lookup used the YouTube channel as the artist
 * and the promo-tagged title verbatim. Both are parsed now, and lrclib search
 * rescues the mismatch.
 */
import assert from 'node:assert';
import { lookupLyrics, parseTrack, cleanTrackTitle, pickBest } from '../src/lib/lyricsLookup.js';

let failed = 0;
const check = (name, fn) => {
  try {
    fn();
    console.log(`  ok   — ${name}`);
  } catch (err) {
    failed++;
    console.log(`  FAIL — ${name}: ${err.message}`);
  }
};

const run = async (name, fn) => {
  try {
    await fn();
    console.log(`  ok   — ${name}`);
  } catch (err) {
    failed++;
    console.log(`  FAIL — ${name}: ${err.message}`);
  }
};

// ── title parsing ─────────────────────────────────────────────────────────
check('an en dash splits the artist out of the title', () => {
  const parsed = parseTrack('Eminem – Mockingbird (Lyrics)');
  assert.equal(parsed.artist, 'Eminem', `artist came out as ${parsed.artist}`);
  assert.equal(cleanTrackTitle(parsed.title), 'Mockingbird', `title came out as ${cleanTrackTitle(parsed.title)}`);
});

check('a hyphen and an em dash split the same way', () => {
  assert.equal(parseTrack('Tom Odell - Another Love').artist, 'Tom Odell');
  assert.equal(parseTrack('Tom Odell — Another Love').artist, 'Tom Odell');
});

check('a long channel name is not mistaken for the artist', () => {
  const parsed = parseTrack('Rap World Official Channel Archives Compilation - Mockingbird');
  assert.equal(parsed.artist, null, 'a 40+ character left side was treated as an artist');
});

check('promo tags come off the title', () => {
  assert.equal(cleanTrackTitle('Mockingbird (Official Video) [HD]'), 'Mockingbird');
  assert.equal(cleanTrackTitle('Mockingbird | Lyrics'), 'Mockingbird');
});

// ── lookup ────────────────────────────────────────────────────────────────
const json = (body, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body,
});

const withFetch = async (router, fn) => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    const reply = router(String(url));
    if (reply === undefined) return json({}, 404);
    return reply;
  };
  try {
    return await fn(calls);
  } finally {
    globalThis.fetch = globalThis.fetch = original;
  }
};

const lyrics = 'Yeah\nI know sometimes things may not always make sense to you right now';

await run('a channel name in the artist slot still finds the lyrics', async () => {
  await withFetch((url) => {
    if (url.includes('/api/get')) return json({}, 404);
    if (url.includes('/api/search') && url.includes('Mockingbird')) {
      return json([
        { trackName: 'Mockingbird', artistName: 'Rap World', plainLyrics: 'wrong take' },
        { trackName: 'Mockingbird', artistName: 'Eminem', plainLyrics: lyrics },
      ]);
    }
    return undefined;
  }, async (calls) => {
    const found = await lookupLyrics({ title: 'Eminem – Mockingbird (Lyrics)', artist: 'Rap World' });
    assert.equal(found, lyrics, 'did not pick the performer over the channel');
    assert.ok(calls.some((c) => c.includes('/api/search')), 'never searched lrclib');
  });
});

await run('an exact lrclib hit short-circuits the search', async () => {
  await withFetch((url) => {
    if (url.includes('/api/get')) return json({ plainLyrics: lyrics });
    return undefined;
  }, async (calls) => {
    const found = await lookupLyrics({ title: 'Mockingbird', artist: 'Eminem' });
    assert.equal(found, lyrics);
    assert.ok(!calls.some((c) => c.includes('/api/search')), 'searched even though the exact call hit');
  });
});

await run('synced lyrics lose their timestamps', async () => {
  await withFetch((url) => {
    if (url.includes('/api/get')) return json({ syncedLyrics: '[00:12.34] Yeah\n[00:15.00] I know' });
    return undefined;
  }, async () => {
    const found = await lookupLyrics({ title: 'Mockingbird', artist: 'Eminem' });
    assert.equal(found, 'Yeah\nI know', `timestamps survived: ${JSON.stringify(found)}`);
  });
});

await run('nothing anywhere returns null, not a throw', async () => {
  await withFetch(() => undefined, async () => {
    const found = await lookupLyrics({ title: 'Some Unreleased Demo', artist: 'Nobody' });
    assert.equal(found, null);
  });
});

await run('lyrics.ovh is the last resort', async () => {
  await withFetch((url) => {
    if (url.includes('lyrics.ovh')) return json({ lyrics: lyrics });
    return undefined;
  }, async () => {
    const found = await lookupLyrics({ title: 'Mockingbird', artist: 'Eminem' });
    assert.equal(found, lyrics);
  });
});

check('pickBest prefers the right artist over a better-known wrong one', () => {
  const best = pickBest([
    { trackName: 'Mockingbird', artistName: 'Rap World', plainLyrics: 'a' },
    { trackName: 'Mockingbird', artistName: 'Eminem', plainLyrics: 'b' },
  ], { title: 'Mockingbird', artist: 'Eminem' });
  assert.equal(best.artistName, 'Eminem');
});

if (failed) {
  console.error(`\n${failed} lyrics check(s) failed`);
  process.exit(1);
}
console.log('\nlyrics lookup checks passed');
