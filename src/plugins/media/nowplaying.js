/**
 * nowplaying.js — .nowplaying — a song as a rich "Now Playing" card.
 *
 * The card is built with the repo's AIRich port (src/lib/NIXCODE.js) — the
 * same builder the Hoshino Ai Bot's plugins use (hsnai's AIRich). That is the
 * shape that actually paints: sections paired one-for-one with submessages
 * (TEXT=2, GRID_IMAGE=1, CODE=5), `unifiedResponse.data` as base64 of the
 * escaped JSON, `forwardedAiBotMessageInfo.botJid`, `forwardOrigin: 4`.
 *
 * Why not the mediaDetailsMetadataList envelope: that capture is a card
 * WhatsApp's OWN AI bot produced server-side. Its media entries resolve
 * against Meta's internal `jarvis-media://` sandbox and a signed
 * `unifiedResponseMutation`; a third-party relay can copy the JSON, but the
 * client has nothing to resolve it against, so it never paints. The audio
 * therefore rides as a normal audio message right after the card.
 *
 * Usage:
 *   .nowplaying <song name | YouTube URL>   search, download, then build the card
 *   .nowplaying                              with an audio/voice message quoted
 *   .nowplaying <title> - <artist>          with an audio quoted, to name it
 *
 * Lyrics are best effort (getLyrics()); a track with none still gets the card.
 * Every send is wrapped: on failure the audio goes out with a text card.
 */
import capabilities from '../../core/capabilities.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import {
  isUrl,
  youtubeSearch,
  youtubeAudioBuffer,
  whatsappAudioBuffer,
  getLyrics,
} from '../../lib/downloader.js';
import { buildNowPlayingArt } from '../../lib/nowPlayingArt.js';
import { prepareWAMessageMedia } from 'baileys';
import { AIRich } from '../../lib/NIXCODE.js';
import brand from '../../../config/brand.js';

const MAX_LYRICS_CHARS = 4000;

/** "Yellow (Official Video)" reads badly on a card — drop the promo tags. */
const cleanTitle = (value) => {
  const raw = String(value || '').trim();
  const stripped = raw
    .replace(/\s*[([][^)\]]*(official|lyric|audio|video|visuali[sz]er|hd|hq|4k|m\/v|mv|remaster(ed)?|live)[^)\]]*[)\]]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return stripped || raw;
};

/** "Artist - Topic" is a YouTube auto-channel, not the artist. */
const cleanArtist = (value) => String(value || '')
  .replace(/\s*-\s*topic$/i, '')
  .replace(/vevo$/i, '')
  .trim();

/** Trims the lyrics to what the code sheet can carry. */
const trimLyrics = (lyrics) => (lyrics.length > MAX_LYRICS_CHARS
  ? `${lyrics.slice(0, MAX_LYRICS_CHARS)}\n…`
  : lyrics);

/** Quoted audio/voice note, if the command replies to one. */
function quotedAudio(m) {
  const quoted = m.quoted;
  if (!quoted) return null;
  const node = quoted.message?.audioMessage || quoted.message?.pttMessage;
  const type = quoted.type || '';
  if (!node && !['audioMessage', 'pttMessage'].includes(type)) return null;
  return { node: node || {}, download: () => quoted.download() };
}

/** Resolves the song the user asked for: quoted audio, a URL, or a search. */
async function resolveTrack({ m, args }) {
  const query = args.join(' ').trim();
  const quoted = quotedAudio(m);

  if (quoted) {
    const buffer = await quoted.download();
    if (!buffer?.length) throw new Error('Could not read the quoted audio.');
    // "<title> - <artist>" names the quoted audio; a bare string is the title.
    const [titlePart, ...rest] = query.split(' - ');
    return {
      buffer,
      mimetype: quoted.node.mimetype || 'audio/mp4',
      title: (titlePart || '').trim() || 'Quoted audio',
      artist: cleanArtist(rest.join(' - ').trim()) || 'Unknown artist',
      duration: null,
      source: null,
    };
  }

  if (!query) return null;

  let audio;
  let searchDuration = null;
  if (isUrl(query)) {
    audio = await youtubeAudioBuffer(query);
  } else {
    const [first] = await youtubeSearch(query);
    if (!first?.url) throw new Error('No song found for that search.');
    searchDuration = first.duration || null;
    audio = await youtubeAudioBuffer(first.url);
  }

  const playable = await whatsappAudioBuffer(audio.buffer, audio.mimetype);
  const rawTitle = audio.title || query;
  // "Artist - Title" is the usual YouTube upload shape.
  const [maybeArtist, ...maybeTitle] = rawTitle.split(' - ');
  const split = maybeTitle.length && maybeArtist.length <= 40;

  return {
    buffer: playable.buffer,
    mimetype: playable.mimetype || 'audio/mpeg',
    title: cleanTitle(split ? maybeTitle.join(' - ') : rawTitle),
    artist: cleanArtist(split ? maybeArtist : audio.author) || 'Unknown artist',
    duration: audio.duration || searchDuration || null,
    source: audio.url || (isUrl(query) ? query : null),
  };
}

/** Plain-text card, used whenever the rich card is unavailable. */
function fallbackText(track, lyrics) {
  const lines = [
    '✦ NOW PLAYING ✦',
    '',
    `🎵 ${track.title}`,
    `🎤 ${track.artist}`,
    `⏱ ${track.duration || 'Unknown'}`,
    '',
  ];
  if (lyrics) lines.push('🎶 LYRICS', '', trimLyrics(lyrics), '');
  lines.push(`— ${brand.name}`);
  return lines.join('\n');
}

/** Bidi isolates, exactly as the reference card wraps media names. */
const iso = (text) => `\u2068${text}\u2069`;

const safePart = (value) => String(value || 'track')
  .replace(/[^a-z0-9._-]+/gi, '_')
  .slice(0, 80) || 'track';

/**
 * The "Now Playing" card, built the way the working card is: the legacy media
 * envelope (botMetadata.unifiedResponseMutation + a jarvis passthrough whose
 * file_metadata resolves the "Audio:" / "Photo:" slots) with each uploaded
 * media registered through addJarvisMedia(). That mutation is the only route to
 * the native player — the rich-response submessage enum has no audio member.
 */
async function sendJarvisCard({ sock, m, jid, track, lyrics, art }) {
  const upload = { upload: sock.waUploadToServer };
  const [audio, cover, card] = await Promise.all([
    prepareWAMessageMedia(
      { audio: track.buffer, mimetype: track.mimetype, ptt: false },
      upload,
    ).then((r) => r.audioMessage).catch(() => null),
    art ? prepareWAMessageMedia({ image: art.cover }, upload)
      .then((r) => r.imageMessage).catch(() => null) : null,
    art ? prepareWAMessageMedia({ image: art.card }, upload)
      .then((r) => r.imageMessage).catch(() => null) : null,
  ]);

  const brandName = brand.display?.name || brand.name;
  const slug = safePart(track.title);
  const root = `sandbox://workspace/nowplaying/${Date.now()}-${slug}`;
  const header = `\u2726 **NOW PLAYING** \u2726\n\n**\ud83c\udfb5 ${track.title}**\n`
    + `\ud83c\udfa4 ${track.artist}\n\u23f1 ${track.duration || 'Unknown'}`;
  const lyricsBody = lyrics ? trimLyrics(lyrics) : null;

  const displayText = [
    header,
    audio ? `Audio: ${iso(track.title)}` : null,
    cover ? `Photo: ${iso('Cover')}` : null,
    card ? `Photo: ${iso('Now Playing')}` : null,
    lyricsBody ? `**\ud83c\udfb6 Lyrics**\n\n\`\`\`text\n${lyricsBody}\n\`\`\`` : null,
    `\u2726 Played with love by **${brandName}** \u2726`,
  ].filter(Boolean).join('\n\n');

  const rich = new AIRich(sock).setLegacyMediaEnvelope({ displayText });
  if (audio) {
    rich.addJarvisMedia({
      resource: `${root}/${slug}.mp3`,
      media: audio,
      filename: `${slug}.mp3`,
      mediaType: 'audio',
      sizeBytes: track.buffer?.length || 0,
    });
  }
  if (cover) {
    rich.addJarvisMedia({
      resource: `${root}/cover.jpg`, media: cover, filename: 'cover.jpg', mediaType: 'image',
    });
  }
  if (card) {
    rich.addJarvisMedia({
      resource: `${root}/card.jpg`, media: card, filename: 'card.jpg', mediaType: 'image',
    });
  }

  rich.addText(header);
  if (audio) rich.addText(`Audio: ${iso(track.title)}`);
  if (cover) rich.addText(`Photo: ${iso('Cover')}`);
  if (card) rich.addText(`Photo: ${iso('Now Playing')}`);
  if (lyricsBody) {
    rich.addText(`**\ud83c\udfb6 Lyrics**`);
    rich.addCode('text', lyricsBody);
  }
  rich.addText(`\u2726 Played with love by **${brandName}** \u2726`);

  await rich.send(jid, { quoted: m });
}

export default {
  name: 'nowplaying',
  aliases: ['np', 'nowplay', 'musiccard'],
  category: 'media',
  description: 'A song as a rich "Now Playing" card: cover art, banner and lyrics. Usage: .nowplaying <song | URL>, or reply to audio',
  cooldown: 15000,
  execute: async ({ m, sock, args }) => {
    const track = await resolveTrack({ m, args }).catch((err) => {
      m.reply.error?.(err.message);
      return null;
    });
    if (!track) return;

    const jid = m.from;

    await withReactionStatus(m, async () => {
      // Lyrics are optional: a lookup failure must not cost the card.
      let lyrics = null;
      if (track.artist && track.artist !== 'Unknown artist') {
        try {
          lyrics = await getLyrics(track.artist, track.title);
        } catch { /* no lyrics, card still ships */ }
      }

      const art = await buildNowPlayingArt({
        title: track.title,
        artist: track.artist,
        brandName: brand.name,
      }).catch(() => null);

      const sendAudio = async () => {
        try {
          await sock.sendMessage(jid, {
            audio: track.buffer,
            mimetype: track.mimetype,
            ptt: false,
          }, { quoted: m });
        } catch { /* the card already carried the song details */ }
      };

      if (capabilities.richResponse) {
        try {
          await sendJarvisCard({ sock, m, jid, track, lyrics, art });
          return;
        } catch (err) {
          console.warn('[nowplaying] mutation card failed, falling back:', err.message);
        }
      }

      await sendAudio();
      await m.reply(fallbackText(track, lyrics));
    });
  },
};
