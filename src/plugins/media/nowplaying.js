import capabilities from '../../core/capabilities.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import {
  isUrl,
  youtubeSearch,
  whatsappAudioBuffer,
} from '../../lib/downloader.js';
import { readFile } from 'node:fs/promises';
import { cleanupDownload, ytdlpDownload } from '../../lib/ytdlp.js';
import { lookupLyrics, parseTrack } from '../../lib/lyricsLookup.js';
import { buildNowPlayingArt } from '../../lib/nowPlayingArt.js';
import { prepareWAMessageMedia } from 'baileys';
import { AIRich } from '../../lib/NIXCODE.js';
import brand from '../../../config/brand.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'A song as a rich "Now Playing" card: cover art, banner and lyrics.',
  couldNotReadThe: 'Could not read the quoted audio.',
  quotedAudioTitle: 'Quoted audio',
  unknownArtist: 'Unknown artist',
  youTubeSearchReturnedNo: 'YouTube search returned no playable result.',
  unknown: 'Unknown',
  nowPlaying: '✦ **NOW PLAYING** ✦\n\n**🎵 {trackTitle}**\n🎤 {artist}\n⏱ {duration}',
  playedWithLoveBy: '✦ Played with love by **{brandName}** ✦',
  audio: 'Audio: {resource}',
  photo: 'Photo: {resource}',
  lyrics: '**🎶 Lyrics**',
  nowPlayingTitle: '✦ NOW PLAYING ✦',
  coverAlt: 'Cover',
  nowPlayingAlt: 'Now Playing',
};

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

/** yt-dlp reports seconds; the card wants 4:11. */
const formatSeconds = (value) => {
  const total = Math.round(Number(value) || 0);
  if (!total) return null;
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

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
    if (!buffer?.length) throw new Error(TEXT.couldNotReadThe);
    // "<title> - <artist>" names the quoted audio; a bare string is the title.
    const [titlePart, ...rest] = query.split(' - ');
    return {
      buffer,
      mimetype: quoted.node.mimetype || 'audio/mp4',
      title: (titlePart || '').trim() || TEXT.quotedAudioTitle,
      artist: cleanArtist(rest.join(' - ').trim()) || TEXT.unknownArtist,
      duration: null,
      source: null,
    };
  }

  if (!query) return null;

  // YouTube.js owns search resolution. The media extractor is used only after
  // we have a concrete URL because this command needs a local MP3 buffer for
  // WhatsApp and the rich card.
  const source = isUrl(query) ? query : (await youtubeSearch(query))[0]?.url;
  if (!source) throw new Error(TEXT.youTubeSearchReturnedNo);
  const download = await ytdlpDownload(source, { mode: 'audio' });
  let raw;
  try {
    raw = await readFile(download.file);
  } finally {
    await cleanupDownload(download.dir);
  }

  // mp3 straight out of yt-dlp is already native, but anything else still gets
  // the container check before WhatsApp sees it.
  const playable = await whatsappAudioBuffer(raw, download.mimetype || 'audio/mpeg');
  const rawTitle = download.title || query;
  // "Artist - Title" is the usual YouTube upload shape. Uploaders use the
  // hyphen, the en dash and the em dash interchangeably, so parseTrack() owns
  // the split; the channel name is only a fallback artist.
  const parsed = parseTrack(rawTitle);

  return {
    buffer: playable.buffer,
    mimetype: playable.mimetype || 'audio/mpeg',
    title: cleanTitle(parsed.title),
    artist: cleanArtist(parsed.artist || download.author) || TEXT.unknownArtist,
    duration: download.duration ? formatSeconds(download.duration) : null,
    source,
  };
}

/** Plain-text card, used whenever the rich card is unavailable. */
function fallbackText(track, lyrics) {
  const lines = [
    TEXT.nowPlayingTitle,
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

/** Alt text inside `![...]` cannot carry brackets or parens. */
const altText = (text) => String(text || '').replace(/[()[\]]/g, '').trim();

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
  const audioResource = `${root}/${slug}.mp3`;
  const coverResource = `${root}/cover.jpg`;
  const cardResource = `${root}/card.jpg`;
  const header = fill(TEXT.nowPlaying, { trackTitle: track.title, artist: track.artist, duration: track.duration || TEXT.unknown });
  const lyricsBody = lyrics ? trimLyrics(lyrics) : null;

  // The body WhatsApp paints is this display_text, and media only appears where
  // the markdown points at a registered resource: `![alt](sandbox://path)`. The
  // "Audio: <title>" / "Photo: <name>" lines the card used to carry name the
  // slots but place nothing, so the bubble arrived with no cover and no player.
  const displayText = [
    header,
    audio ? `![${altText(`${track.title} - ${track.artist}`)}](${audioResource})` : null,
    cover ? `![${altText(TEXT.coverAlt)}](${coverResource})` : null,
    card ? `![${altText(TEXT.nowPlayingAlt)}](${cardResource})` : null,
    lyricsBody ? `**\ud83c\udfb6 Lyrics**\n\n\`\`\`text\n${lyricsBody}\n\`\`\`` : null,
    fill(TEXT.playedWithLoveBy, { brandName: brandName }),
  ].filter(Boolean).join('\n\n');

  const rich = new AIRich(sock).setLegacyMediaEnvelope({ displayText });
  if (audio) {
    rich.addJarvisMedia({
      resource: audioResource,
      media: audio,
      filename: `${slug}.mp3`,
      mediaType: 'audio',
      sizeBytes: track.buffer?.length || 0,
    });
  }
  if (cover) {
    rich.addJarvisMedia({
      resource: coverResource, media: cover, filename: 'cover.jpg', mediaType: 'image',
    });
  }
  if (card) {
    rich.addJarvisMedia({
      resource: cardResource, media: card, filename: 'card.jpg', mediaType: 'image',
    });
  }

  rich.addText(header);
  if (audio) rich.addText(fill(TEXT.audio, { resource: iso(track.title) }));
  if (cover) rich.addText(fill(TEXT.photo, { resource: iso(TEXT.coverAlt) }));
  if (card) rich.addText(fill(TEXT.photo, { resource: iso(TEXT.nowPlayingAlt) }));
  if (lyricsBody) {
    rich.addText(TEXT.lyrics);
    rich.addCode('text', lyricsBody);
  }
  rich.addText(fill(TEXT.playedWithLoveBy, { brandName: brandName }));

  await rich.send(jid, { quoted: m });
}

export default {
  name: 'nowplaying',
  aliases: ['np', 'nowplay', 'musiccard'],
  category: 'media',
  description: TEXT.description,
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
      // Best effort: the resolver searches by title too, so a channel name in
      // the artist slot no longer costs the lyric sheet.
      let lyrics = null;
      try {
        lyrics = await lookupLyrics({ title: track.title, artist: track.artist });
      } catch { /* no lyrics, card still ships */ }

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
