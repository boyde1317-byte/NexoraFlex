import { webClient } from '../../lib/webClient.js';
import { copyResultCard, mixedCard } from '../../lib/interactiveKit.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Search for a podcast on iTunes.',
  usage: 'Usage: `{prefix}podcast <name>`',
  podcastSearchTitle: 'PODCAST SEARCH',
  podcastByGenresEpisodes: '🎙️ *PODCAST: {collectionName}*\n*By:* {artistName}\n\n*Genres:* {genres}\n*Episodes:* {trackCount}\n\n🔗 *Link:* {collectionViewUrl}',
  episodesAvailable: '🎙️ *{collectionName}* — {trackCount} episodes available. ✦',
  podcastsFooter: 'NEXORA • Podcasts',
  searchAnother: '🔍 Search Another',
  findMusic: '🎵 Find Music',
  failed: 'Failed to find podcast: {error}',
};

export default {
  name: 'podcast',
  aliases: ['podcasts'],
  category: 'media',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const query = args.join(' ').trim();
    if (!query) {
      return await m.reply.info(fill(TEXT.usage, { prefix: prefix }), TEXT.podcastSearchTitle);
    }

    try {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=podcast&limit=1`;
      const { data } = await webClient.fetch(url, { useCache: true });

      if (!data.results || data.results.length === 0) {
        throw new Error(fill(strings.common.notFoundThing, { thing: 'Podcast' }));
      }

      const pod = data.results[0];

      const text = fill(TEXT.podcastByGenresEpisodes, { collectionName: pod.collectionName, artistName: pod.artistName, genres: (pod.genres || []).join(', '), trackCount: pod.trackCount, collectionViewUrl: pod.collectionViewUrl });

      let msgOptions = { text };
      if (pod.artworkUrl600) {
        msgOptions = {
          image: { url: pod.artworkUrl600 },
          caption: text
        };
      }

      await sock.sendMessage(m.from, msgOptions, { quoted: m });

      try {
        await mixedCard(sock, m.from, {
          text: fill(TEXT.episodesAvailable, { collectionName: pod.collectionName, trackCount: pod.trackCount }),
          footer: TEXT.podcastsFooter,
        }, [
          { kind: 'action', label: TEXT.searchAnother, cmd: `${prefix}podcast` },
          { kind: 'action', label: TEXT.findMusic,      cmd: `${prefix}play` },
        ], { quoted: m });
      } catch (_) {}
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
