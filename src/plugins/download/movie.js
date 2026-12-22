import { selectMenu } from '../../lib/interactiveKit.js';

// Edit text here
const TEXT = {
  description: 'Search movies & series, sends 360p video. Usage: .movie <name> | .movie trending',
  usage: 'Usage: `.movie <name>`\n`.movie trending`',
  results: '🎬 Results for "{query}"',
  trending: '🔥 Trending now',
  pick: '🎬 Pick a title',
  sending: '⬇️ Sending {title} (360p, {size} MB)...',
  caption: '🎬 *{title}* (360p)',
  none: 'No results for "{query}".',
  failed: '⨯ Movie failed: {error}',
};

const API = 'https://api.omegatech.app/api/movie/MovieBox-pro-4';

async function api(params) {
  const res = await fetch(`${API}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(60000) });
  const json = await res.json().catch(() => null);
  if (!json?.success) throw new Error(json?.error || `HTTP ${res.status}`);
  return json.data;
}

export default {
  name: 'movie',
  aliases: ['moviebox', 'film'],
  category: 'download',
  description: TEXT.description,
  cooldown: 10000,
  execute: async ({ sock, m, args, prefix = '.' }) => {
    try {
      if (args[0] === 'get') {
        const [, subjectId, detailPath] = args;
        const data = await api({ action: 'sources', subjectId, detailPath: detailPath || '' });
        const q = (data.qualities || []).find(x => x.quality === '360p') || (data.qualities || []).at(-1);
        if (!q?.directUrl) throw new Error('no 360p source');
        const size = Math.round(Number(q.size || 0) / 1e6);
        await m.reply(TEXT.sending.replace('{title}', data.title || 'Movie').replace('{size}', size));
        await sock.sendMessage(m.from, {
          video: { url: q.directUrl },
          mimetype: 'video/mp4',
          caption: TEXT.caption.replace('{title}', data.title || 'Movie'),
        }, { quoted: m });
        return;
      }
      const trending = args[0] === 'trending';
      const query = args.join(' ').trim();
      if (!query) return m.reply(TEXT.usage);
      const data = trending ? await api({ action: 'trending' }) : await api({ action: 'search', q: query });
      const items = (data.items || []).slice(0, 10);
      if (!items.length) return m.reply(TEXT.none.replace('{query}', query));
      const top = items[0];
      await selectMenu(sock, m.from, {
        text: trending ? TEXT.trending : TEXT.results.replace('{query}', query),
        title: (top.title || '').slice(0, 60),
        subtitle: [top.genre, top.releaseDate?.slice(0, 4)].filter(Boolean).join(' • '),
        thumbnail: top.cover,
      }, TEXT.pick, [{
        title: TEXT.pick,
        rows: items.map((v, i) => ({
          id: `${prefix}movie get ${v.subjectId} ${v.detailPath || ''}`,
          title: `${i + 1}. ${v.title}`.slice(0, 60),
          description: [v.releaseDate?.slice(0, 4), v.genre, v.imdbRatingValue ? `⭐ ${v.imdbRatingValue}` : ''].filter(Boolean).join(' • '),
        })),
      }], [], { quoted: m });
    } catch (e) {
      await m.reply(TEXT.failed.replace('{error}', e.message));
    }
  },
};
