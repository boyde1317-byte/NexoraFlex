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
import crypto from 'node:crypto';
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
import { generateWAMessage } from 'baileys';
import {
  buildUnifiedResponse,
  buildBotForwardedEnvelope,
  buildMediaPassthrough,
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

/**
 * Uploads an image buffer to WhatsApp's media CDN and returns the URL the
 * client can fetch. Imagine primitives reference images by URL, so the bytes
 * have to live somewhere WhatsApp will serve — the same call AIRich's own
 * rehost path makes, minus the pointless fetch of a URL we already hold.
 */
async function hostImage(sock, buffer) {
  if (!buffer?.length) return null;
  const fileEncSha256B64 = crypto.createHash('sha256').update(buffer).digest('base64');
  const up = await sock.waUploadToServer(buffer, {
    mediaType: 'image',
    fileEncSha256B64,
    timeoutMs: 20000,
  });
  return up?.mediaUrl || up?.url || (up?.directPath ? `https://mmg.whatsapp.net${up.directPath}` : null);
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

/** JSON with every char >= U+007F escaped, the form the working cards carry. */
const escapeJson = (obj) => JSON.stringify(obj)
  .replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** Seconds -> ms, accepting both a number and a protobuf Long. */
const tsMs = (ts) => {
  const seconds = typeof ts === 'number' ? ts : Number(ts?.toNumber?.() ?? ts ?? 0) || Math.floor(Date.now() / 1000);
  return seconds * 1000;
};

const b64 = (value) => (value == null ? '' : Buffer.isBuffer(value) ? value.toString('base64') : String(value));

/**
 * The "Now Playing" card: sections name the media slots and the audio rides in
 * `botMetadata.unifiedResponseMutation.mediaDetailsMetadataList`, which is what
 * makes the client draw its native player. Images travel as grid submessages
 * (the AIRich-proven route) instead of further mutation entries.
 */
async function sendMutationCard({ sock, jid, track, lyrics, coverUrl, cardUrl }) {
  const audioProto = await generateWAMessage(
    jid,
    { audio: track.buffer, mimetype: track.mimetype, ptt: false },
    { upload: sock.waUploadToServer, userJid: sock.user?.id || '0@s.whatsapp.net' },
  ).then((built) => built.message.audioMessage).catch(() => null);

  const slug = (track.title || 'track').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'track';
  const trackPath = `sandbox://workspace/nowplaying/${slug}/track.mp3`;
  const brandName = brand.display?.name || brand.name;

  const gridSub = (url, name) => ({
    messageType: 1,
    gridImageMetadata: {
      gridImageUrl: { imagePreviewUrl: url },
      imageUrls: [{ imagePreviewUrl: url, imageHighResUrl: url, sourceUrl: url, name }],
    },
  });

  const headerText = `\u2726 **NOW PLAYING** \u2726\n\n**\ud83c\udfb5 ${track.title}**\n`
    + `\ud83c\udfa4 ${track.artist}\n\u23f1 ${track.duration || 'Unknown'}`;
  const lyricsBody = lyrics ? trimLyrics(lyrics) : null;

  const sections = [
    section(primitives.markdown(headerText), { typename: null }),
  ];
  const submessages = [{ messageType: 2, messageText: `NOW PLAYING — ${track.title}` }];

  if (audioProto) {
    sections.push(section(primitives.markdown(`Audio: ${iso(track.title)}`), { typename: null }));
    submessages.push({ messageType: 2, messageText: `Audio: ${track.title}` });
  }
  if (coverUrl) {
    sections.push(section(primitives.markdown(`Photo: ${iso('Cover')}`), { typename: null }));
    submessages.push(gridSub(coverUrl, 'Cover'));
  }
  if (cardUrl) {
    sections.push(section(primitives.markdown(`Photo: ${iso('Now Playing')}`), { typename: null }));
    submessages.push(gridSub(cardUrl, 'Now Playing'));
  }
  if (lyricsBody) {
    sections.push(section(primitives.markdown('**\ud83c\udfb6 Lyrics**'), { typename: null }));
    submessages.push({ messageType: 2, messageText: 'Lyrics' });
    sections.push(section(primitives.codeBlocks({ blocks: [{ content: lyricsBody, type: 'DEFAULT' }] }), { typename: null }));
    submessages.push({
      messageType: 5,
      codeMetadata: { codeLanguage: 'text', codeBlocks: [{ content: lyricsBody, type: 'DEFAULT' }] },
    });
  }
  sections.push(section(primitives.markdown(`\u2726 Played with love by **${brandName}** \u2726`), { typename: null }));
  submessages.push({ messageType: 2, messageText: `Played with love by ${brandName}` });

  const files = audioProto
    ? [{
      path: trackPath,
      filename: `${slug}.mp3`,
      fileSha256: b64(audioProto.fileSha256),
      fileEncSha256: b64(audioProto.fileEncSha256),
      mediaKey: b64(audioProto.mediaKey),
      directPath: audioProto.directPath,
      fileLength: track.buffer?.length || 0,
      mediaKeyTimestampMs: tsMs(audioProto.mediaKeyTimestamp),
      mimetype: audioProto.mimetype || track.mimetype,
      mediaType: 'audio',
    }]
    : [];

  const unified = buildUnifiedResponse({
    sections,
    typename: null,
    passthrough: files.length
      ? buildMediaPassthrough({
        files,
        displayText: `\u2726 **NOW PLAYING** \u2726\n\n**\ud83c\udfb5 ${track.title}**\n\ud83c\udfa4 ${track.artist}\n\u23f1 ${track.duration || 'Unknown'}`
          + (lyricsBody ? `\n\n**\ud83c\udfb6 Lyrics**\n\n\`\`\`text\n${lyricsBody}\n\`\`\`` : '')
          + `\n\n\u2726 Played with love by **${brandName}** \u2726`,
      })
      : undefined,
  });

  // The builder takes an object or a Buffer; hand it the escaped JSON so the
  // base64 payload carries \uXXXX escapes like the working cards do.
  const envelope = buildBotForwardedEnvelope({
    unified: Buffer.from(escapeJson(unified), 'utf8'),
    dataEncoding: 'base64',
    submessages,
    mediaDetails: audioProto ? [mediaDetailEntry(audioProto)] : [],
    disclaimer: `${track.title} — ${track.artist}`,
    proof: null,
    botResponseId: null,
    messageSecret: false,
    sharingScore: 2,
  });

  await sock.relayMessage(jid, envelope, {});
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

      const [coverUrl, cardUrl] = await Promise.all([
        art ? hostImage(sock, art.cover).catch(() => null) : null,
        art ? hostImage(sock, art.card).catch(() => null) : null,
      ]);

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
          await sendMutationCard({ sock, jid, track, lyrics, coverUrl, cardUrl });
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
