import { withReactionStatus } from '../../lib/cosmetics.js';
import { actionCardWithAd, mixedCard } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { getLyrics } from '../../lib/downloader.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Fetch song lyrics. Usage: .lyrics <artist> - <title>',
  usage: 'Usage: `{prefix}lyrics <artist> - <title>`\n\nExample: `{prefix}lyrics Coldplay - Yellow`',
  message: 'LYRICS',
  empty: 'No lyrics found for that song. Check the artist and title.',
  message2: '{value}\n\n… (truncated)',
  label: '🎵 Play This Song',
  label2: '🎵 Search Another',
  label3: '🎤 Artist Info',
  body: 'by {value}',
  message3: '🎵 *{title}* by {value}\n\n{trimmed}',
  failed: 'Failed to fetch lyrics: {error}',
};

export default {
  name: 'lyrics',
  aliases: ['lyric'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 6000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const query = args.join(' ').trim();
    if (!query || !query.includes('-')) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.message
      );
    }

    await withReactionStatus(m, async () => {
      try {
        const [artist, ...rest] = query.split('-');
        const title = rest.join('-').trim();
        const lyrics = await getLyrics(artist.trim(), title);

        if (!lyrics || !lyrics.trim()) {
          throw new Error(TEXT.empty);
        }

        const trimmed = lyrics.length > 3500 ? fill(TEXT.message2, { value: lyrics.slice(0, 3500) }) : lyrics;
        const thumbnailUrl = await getBrandThumbnail();
        const searchUrl = `https://genius.com/search?q=${encodeURIComponent(`${artist.trim()} ${title}`)}`;
        try {
          await actionCardWithAd(sock, m.from, { text: trimmed }, [
            { label: TEXT.label, cmd: `${p}play ${artist.trim()} ${title}` },
          { label: TEXT.label2, cmd: `${p}lyrics` },
          { label: TEXT.label3,     cmd: `${p}artist ${artist.trim()}` },
          ], {
            title:    `🎵 ${title.toUpperCase()}`,
            body:     fill(TEXT.body, { value: artist.trim() }),
            sourceUrl: searchUrl,
            thumbnailUrl,
            originalImageUrl: thumbnailUrl,
            renderLargerThumbnail: false,
          }, { quoted: m });
        } catch (_) {
          await m.reply(fill(TEXT.message3, { title, value: artist.trim(), trimmed }));
        }
      } catch (err) {
        await m.reply.error(fill(TEXT.failed, { error: err.message }));
      }
    });
  }
};
