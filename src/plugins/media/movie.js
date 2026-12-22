import { Providers, webClient } from '../../lib/webClient.js';
import { copyResultCard, mixedCard } from '../../lib/interactiveKit.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Lookup movie or series information.',
  usage: 'Usage: `{prefix}imdb <title>`',
  movieLookupTitle: 'MOVIE LOOKUP',
  noAwardsListed: 'No awards listed',
  dirCast: '🎬 *{title} ({year})*\n\n⭐ {imdbRating}/10 | ⏱️ {runtime} | 📅 {released}\n🎭 {genre}\n🎬 Dir: {director}\n🌟 Cast: {actors}\n🏆 {data}\n\n{plot}',
  foundWantMore: '🎬 Found *{title}*. Want more?',
  movieDbFooter: 'NEXORA • Movie DB',
  findSoundtrack: '🎵 Find Soundtrack',
  anotherMovie: '🎬 Another Movie',
  searchTv: '📺 Search TV',
  failed: 'Failed to find movie: {error}',
};

export default {
  name: 'imdb',
  aliases: ['omdb', 'movieinfo'],
  category: 'media',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const query = args.join(' ').trim();
    if (!query) {
      return await m.reply.info(fill(TEXT.usage, { prefix: prefix }), TEXT.movieLookupTitle);
    }

    try {
      const apiKey = process.env.OMDB_API_KEY;
      if (!apiKey) return await m.reply.error(strings.common.notConfigured);

      const url = `http://www.omdbapi.com/?t=${encodeURIComponent(query)}&apikey=${apiKey}`;
      const { data } = await webClient.fetch(url, { useCache: true });

      if (data.Response === 'False') {
        throw new Error(data.Error);
      }

      const ratings = data.Ratings
        ? data.Ratings.map(r => `${r.Source === 'Internet Movie Database' ? 'IMDb' : r.Source}: ${r.Value}`).join(' | ')
        : `IMDb: ${data.imdbRating}/10`;

      const text = fill(TEXT.dirCast, { title: data.Title, year: data.Year, imdbRating: data.imdbRating, runtime: data.Runtime, released: data.Released, genre: data.Genre, director: data.Director, actors: data.Actors, data: data.Awards !== 'N/A' ? data.Awards : TEXT.noAwardsListed, plot: data.Plot });

      let msgOptions = { text };
      if (data.Poster && data.Poster !== 'N/A') {
        msgOptions = {
          image: { url: data.Poster },
          caption: text
        };
      }

      await sock.sendMessage(m.from, msgOptions, { quoted: m });

      try {
        await mixedCard(sock, m.from, {
          text: fill(TEXT.foundWantMore, { title: data.Title }),
          footer: TEXT.movieDbFooter,
        }, [
          { kind: 'action', label: TEXT.findSoundtrack,  cmd: `${prefix}play ${data.Title} soundtrack` },
          { kind: 'action', label: TEXT.anotherMovie,   cmd: `${prefix}imdb` },
          { kind: 'action', label: TEXT.searchTv,       cmd: `${prefix}imdb` },
        ], { quoted: m });
      } catch (_) {}
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
