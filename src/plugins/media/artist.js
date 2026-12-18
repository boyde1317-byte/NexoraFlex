import { webClient } from '../../lib/webClient.js';
import { copyResultCard, mixedCard } from '../../lib/interactiveKit.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Search for an artist on iTunes.',
  usage: 'Usage: `{prefix}artist <name>`',
  artistLookupTitle: 'ARTIST LOOKUP',
  artistGenreAppleMusic: '🎤 *ARTIST: {artistName}*\n\n*Genre:* {primaryGenreName}\n*Apple Music:* {artistLinkUrl}',
  foundOnAppleMusic: '🎤 Found *{artistName}* on Apple Music. ✦',
  artistLookupFooter: 'NEXORA • Artist Lookup',
  playSongs: '🎵 Play Songs',
  getLyrics: '📝 Get Lyrics',
  anotherArtist: '🎤 Another Artist',
  failed: 'Failed to find artist: {error}',
};

export default {
  name: 'artist',
  aliases: ['singer', 'band'],
  category: 'media',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const query = args.join(' ').trim();
    if (!query) {
      return await m.reply.info(fill(TEXT.usage, { prefix: prefix }), TEXT.artistLookupTitle);
    }

    try {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=musicArtist&limit=1`;
      const { data } = await webClient.fetch(url, { useCache: true });

      if (!data.results || data.results.length === 0) {
        throw new Error(fill(strings.common.notFoundThing, { thing: 'Artist' }));
      }

      const artist = data.results[0];

      const text = fill(TEXT.artistGenreAppleMusic, { artistName: artist.artistName, primaryGenreName: artist.primaryGenreName, artistLinkUrl: artist.artistLinkUrl });

      let msgOptions = { text };
      if (artist.artworkUrl100) {
        msgOptions = {
          image: { url: artist.artworkUrl100.replace('100x100', '600x600') },
          caption: text
        };
      }
      await sock.sendMessage(m.from, msgOptions, { quoted: m });

      try {
        await mixedCard(sock, m.from, {
          text: fill(TEXT.foundOnAppleMusic, { artistName: artist.artistName }),
          footer: TEXT.artistLookupFooter,
        }, [
          { kind: 'action', label: TEXT.playSongs,   cmd: `${prefix}play ${artist.artistName}` },
          { kind: 'action', label: TEXT.getLyrics,   cmd: `${prefix}lyrics` },
          { kind: 'action', label: TEXT.anotherArtist, cmd: `${prefix}artist` },
        ], { quoted: m });
      } catch (_) {}
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
