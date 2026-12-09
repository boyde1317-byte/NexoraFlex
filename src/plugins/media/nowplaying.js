/**
 * nowplaying.js — .nowplaying — a song as a rich "Now Playing" bubble.
 *
 * Builds the GenAI "media mutation" card: the audio, a drawn cover and a
 * wide banner are uploaded to WhatsApp's CDN first, then referenced from
 * `messageContextInfo.botMetadata.unifiedResponseMutation.
 * mediaDetailsMetadataList`, and the card's own sections point at those
 * slots by name ("Audio: …", "Photo: Cover", "Photo: Now Playing"). Nothing
 * rides as a separate message, so the bubble is one thing to read.
 *
 * Usage:
 *   .nowplaying <song name | YouTube URL>   search, download, then build the card
 *   .nowplaying                              with an audio/voice message quoted
 *   .nowplaying <title> - <artist>          with an audio quoted, to name it
 *
 * Lyrics are best effort (genius-backed getLyrics()); a track with no lyrics
 * still gets the full card, just without the lyrics sheet.
 *
 * Rendering caveat: like every botForwardedMessage card in this repo, the
 * client decides whether to paint the rich bubble. The relay is wrapped, and
 * on any failure the audio goes out as a normal audio message plus a text
 * card with the lyrics, so the song is never lost.
 */
import { generateWAMessage } from 'baileys';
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
import {
  buildUnifiedResponse,
  buildBotForwardedEnvelope,
  provenProof,
  mediaDetailEntry,
  primitives,
  section,
} from '../../lib/genaiRich.js';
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

/** Uploads one media payload and returns the proto message (audioMessage, imageMessage, …). */
async function uploadProto(sock, jid, content) {
  const built = await generateWAMessage(jid, content, {
    upload: sock.waUploadToServer,
    userJid: sock.user?.id || '0@s.whatsapp.net',
  });
  return built.message;
}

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

/** Builds the card payload: one section per media slot, then the lyrics sheet. */
function buildSections({ track, lyrics, hasAudio, hasCover, hasCard }) {
  const sections = [
    section(primitives.markdown(
      `✦ **NOW PLAYING** ✦\n\n**🎵 ${track.title}**\n🎤 ${track.artist}\n⏱ ${track.duration || 'Unknown'}`,
    )),
  ];

  if (hasAudio) sections.push(section(primitives.markdown(`Audio: ${track.title}`)));
  if (hasCover) sections.push(section(primitives.markdown('Photo: Cover')));
  if (hasCard) sections.push(section(primitives.markdown('Photo: Now Playing')));

  if (lyrics) {
    const trimmed = lyrics.length > MAX_LYRICS_CHARS
      ? `${lyrics.slice(0, MAX_LYRICS_CHARS)}\n…`
      : lyrics;
    sections.push(section(primitives.markdown('**🎶 Lyrics**')));
    sections.push(section(primitives.codeBlocks({ blocks: [{ content: trimmed, type: 'DEFAULT' }] })));
  }

  sections.push(section(primitives.markdown(
    `✦ Played with love by **${brand.display?.name || brand.name}** ✦`,
  )));
  sections.push(section(primitives.markdown(
    'Media in this message can be viewed in WhatsApp on a device that supports it.',
  )));

  return sections;
}

/** Plain-text card, used whenever the rich relay is unavailable. */
function fallbackText(track, lyrics) {
  const lines = [
    '✦ NOW PLAYING ✦',
    '',
    `🎵 ${track.title}`,
    `🎤 ${track.artist}`,
    `⏱ ${track.duration || 'Unknown'}`,
    '',
  ];
  if (lyrics) lines.push('🎶 LYRICS', '', lyrics.length > MAX_LYRICS_CHARS ? `${lyrics.slice(0, MAX_LYRICS_CHARS)}…` : lyrics, '');
  lines.push(`— ${brand.name}`);
  return lines.join('\n');
}

export default {
  name: 'nowplaying',
  aliases: ['np', 'nowplay', 'musiccard'],
  category: 'media',
  description: 'A song as a rich "Now Playing" bubble: audio, cover art and lyrics. Usage: .nowplaying <song | URL>, or reply to audio',
  cooldown: 15000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const jid = m.from;

    let track;
    try {
      track = await resolveTrack({ m, args });
    } catch (err) {
      return await m.reply.error(`Couldn't get that audio: ${err.message}`);
    }

    if (!track) {
      return await m.reply.info(
        `Usage: \`${p}nowplaying <song name or YouTube URL>\`\n\n`
        + `Or reply to an audio message with \`${p}nowplaying\` (add \`Title - Artist\` to name it).\n\n`
        + `Example: \`${p}nowplaying UdieNnx - STRUCT\``,
        'NOW PLAYING',
      );
    }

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

      // Upload first — the mutation can only reference media that exists.
      const [audioProto, coverProto, cardProto] = await Promise.all([
        uploadProto(sock, jid, { audio: track.buffer, mimetype: track.mimetype, ptt: false })
          .then((msg) => msg.audioMessage).catch(() => null),
        art ? uploadProto(sock, jid, { image: art.cover })
          .then((msg) => msg.imageMessage).catch(() => null) : null,
        art ? uploadProto(sock, jid, { image: art.card })
          .then((msg) => msg.imageMessage).catch(() => null) : null,
      ]);

      const mediaDetails = [audioProto, coverProto, cardProto]
        .filter(Boolean)
        .map((proto) => mediaDetailEntry(proto));

      const sections = buildSections({
        track,
        lyrics,
        hasAudio: !!audioProto,
        hasCover: !!coverProto,
        hasCard: !!cardProto,
      });

      const unified = buildUnifiedResponse({ sections });
      // Wire shape follows the device-proven HTML card (htmlGames.js), NOT the
      // bare capture: `data` is ASCII base64 of the JSON (raw UTF-8 bytes relay
      // fine but the client refuses to paint them), the proven verification
      // blob is attached (an unverified botForwardedMessage is dropped as
      // "your version of WhatsApp doesn't support it"), and `submessages`
      // carries a text line so a client that will not paint the bubble still
      // shows the track instead of an empty unsupported-message notice.
      const envelope = buildBotForwardedEnvelope({
        unified,
        mediaDetails,
        dataEncoding: 'base64',
        submessages: [{ messageType: 2, messageText: `${track.title} — ${track.artist}` }],
        proof: await provenProof(),
      });

      if (capabilities.richResponse) {
        try {
          await sock.relayMessage(jid, envelope, {});
          return;
        } catch (err) {
          console.warn('[nowplaying] rich relay failed, falling back:', err.message);
        }
      }

      // Fallback: the song itself, then the card as text.
      try {
        await sock.sendMessage(jid, {
          audio: track.buffer,
          mimetype: track.mimetype,
          ptt: false,
        }, { quoted: m });
      } catch { /* text below is the last resort */ }
      await m.reply(fallbackText(track, lyrics));
    });
  },
};
