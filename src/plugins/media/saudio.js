import { downloadMediaMessage } from 'baileys';
import {
  sendSoundSticker,
  sendSoundStickerParts,
  buildStickerFromParts,
  readAudioSticker,
  describeStickerShape,
  isAudioDownloadable,
  downloadStickerAudio,
  downloadStickerBuffer,
  extractEmbeddedOgg,
  transcodeAudio,
  probeMedia,
  SOUND_STICKER_LIMITS,
} from '../../lib/soundSticker.js';
import {
  describeContent,
  resolveLinkedAudio,
  downloadLinkedAudio,
  archivedContent,
} from '../../lib/audioStickerLink.js';
import brand from '../../../config/brand.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Sound stickers: convert video, extract sound, link image and audio, or pair them in two steps.',
  replyToThe: 'Reply to the sound with this image, so I know which sound to use.',
  iCannotFindThe: 'I cannot find the sound that image replies to any more.',
  notConsulted: 'not consulted',
  iCannotSeeA: 'I cannot see a sticker in that reply. Reply to the sticker itself and try again.{seen}',
  couldNotDownloadThat: 'Could not download that sticker\'s sound. It may have expired.{seen}',
  iCannotReachThe: 'I cannot reach the sound on that sticker. WhatsApp strips the clip from quoted copies, so the bot reads it from its own archive, and there is no archived copy of this one. Send the sticker again and reply to that copy.{seen}',
  thatIsASound: 'That is a sound sticker, but its archived copy was stored without the clip. That archive entry predates sound-sticker decoding, so the track is gone and nothing can recover it. A sticker the bot receives from now on will work.{seen}',
  iFoundNoClip: 'I found no clip in the quote or in the archive for that sticker. If it is a sound sticker, its archive entry predates sound-sticker decoding and the track is gone. A sticker the bot receives from now on will work.{seen}',
  thatStickerHasNo: 'That sticker has no sound attached — it is an ordinary sticker.{seen}',
  couldNotDownloadThat2: 'Could not download that image — it may have expired.',
  thatSoundHasNo: 'That sound has no audio track in it.',
  thatSoundIsS: 'That sound is {seconds}s. Sound stickers cap at {maxSeconds}s.',
  replyToA: 'Reply to a separate image/sticker or audio with `{prefix}saudio pair`, then reply to the other half with the same command within 5 minutes.',
  imageSticker: 'image/sticker',
  couldNotDownloadThat3: 'Could not download that {part}: {error}',
  thatIsEmptyOr: 'That {part} is empty or could not be downloaded.',
  thatFileIsToo: 'That file is too large to process. Try a smaller image or audio clip.',
  savedTheNowReply: 'Saved the {part}. Now reply to the {otherPart} with {prefix}saudio pair within 5 minutes.',
  thatFileHasNo: 'That file has no audio track to attach.',
  soundStickerCreatedFrom: '{botName}: sound sticker created from the image/sticker and audio.',
  replyToA2: 'Reply to a sound sticker with `{prefix}saudio get` to pull its sound out.',
  replyToAn: 'Reply to an image that replies to a sound with `{prefix}saudio stitch`.',
  thatClipIsAbout: 'That clip is about {seconds}s. Sound stickers cap at {maxSeconds}s.',
  couldNotDownloadThat4: 'Could not download that video: {error}',
  replyToA3: 'Reply to a video of up to {animatedMaxSeconds} seconds with {prefix}saudio',
  thatVideoIsToo: 'That video is too large to process, try a shorter clip.',
  thatClipIsS: 'That clip is {seconds}s. Sound stickers cap at {maxSeconds}s.',
  thatVideoHasNo: 'That video has no sound, so there is nothing to stick.',
  soundStickerSentS: '{botName}: sound sticker sent ({seconds}s).',
  thatIsAudioOn: 'That is audio on its own. Send an image as a reply to it, then reply to the image with `{prefix}saudio` to stitch them into one sticker.',
  usage: '📢 *{botName} — Sound Stickers*\n\n• `{prefix}saudio` — reply to a video and it comes back as a sound sticker (video visuals up to {animatedMaxSeconds}s).\n• `{prefix}saudio get` — reply to a sound sticker and the sound comes back as audio.\n• `{prefix}saudio stitch` — send the sound, reply to it with the image, then reply to the image with this.\n\n• `{prefix}saudio pair` — reply to a separate sticker/image or audio; send the other half with the same command within 5 minutes.\n`{prefix}saudio vn` returns the sound as a voice note. Add a number to cap the track, e.g. `{prefix}saudio 8`.\nAliases: `{prefix}audiosticker`, `{prefix}asticker`.',
  quotedCopy: 'the quoted copy',
  archive: 'the archive',
  noStanzaId: 'no stanza id to look up',
  noArchivedCopy: 'no archived copy of that stanza',
  archivedNoClip: 'archived copy has no clip{wrapper}',
  wrapperOnly: ' (sound sticker, wrapper only)',
  archivedHasClip: 'archived copy has the clip',
  downloadFailed: 'download failed',
  seenDiagnostic: '\n\n_seen ({source}): {shape}{extra}_',
  audioPart: 'audio',
};

const pendingPairs = new Map();
const PAIR_TTL_MS = 5 * 60 * 1000;
const MAX_PENDING_PAIRS = 10;

/** Words that force a mode. Anything numeric is still a seconds cap. */
const MODES = {
  get: 'extract',
  extract: 'extract',
  sound: 'extract',
  vn: 'voice',
  voice: 'voice',
  stitch: 'stitch',
  make: 'stitch',
  image: 'stitch',
  pair: 'pair',
  combine: 'pair',
};

const usage = (p = '.') => fill(TEXT.usage, {
  botName: brand.display?.name || brand.name,
  prefix: p,
  animatedMaxSeconds: SOUND_STICKER_LIMITS.animatedMaxSeconds,
});

/** Download the image half, falling back to the archived original. */
async function downloadImage(target, m) {
  try {
    const buf = await target.download();
    if (buf?.length) return buf;
  } catch { /* fall through to the archive */ }

  const original = archivedContent(m, target.key?.id);
  if (original) {
    try {
      const buf = await downloadMediaMessage(
        { message: original, key: { id: target.key?.id, remoteJid: m.from } },
        'buffer',
        {}
      );
      if (buf?.length) return buf;
    } catch { /* nothing else to try */ }
  }
  return null;
}

/** The sound behind the image: one hop for a caption, two hops for a reply. */
async function findSound(m, selfImage) {
  if (!selfImage) return resolveLinkedAudio(m);

  const quoted = m.quoted;
  if (!quoted?.key?.id) {
    return { ok: false, reason: TEXT.replyToThe };
  }
  const content = archivedContent(m, quoted.key.id) || quoted.message;
  if (!content) {
    return { ok: false, reason: TEXT.iCannotFindThe };
  }
  const { type, node } = describeContent(content);
  return { ok: true, stanzaId: quoted.key.id, type, node, content };
}

/** Sound sticker → its sound, as audio (or a voice note). */
async function runExtract({ sock, m, target, sticker, voice }) {
  let half = sticker;
  let source = TEXT.quotedCopy;
  let downloadError = '';

  // The archive holds the message as it first arrived, which is the same
  // reason .vv needs an archive fallback. It is the only copy that still has
  // the clip when WhatsApp strips it from the quote, and the only copy whose
  // media keys are intact when the quote keeps the node but blanks them.
  // The archive is the only copy that still has the clip once WhatsApp strips
  // it from the quote, so a refusal has to say whether the archive even holds
  // this sticker. Answering "ordinary sticker" to a sound sticker whose
  // archived copy was stored before sound-sticker decoding landed is the one
  // reply the owner cannot act on.
  let archiveNote = TEXT.notConsulted;
  const fromArchive = () => {
    if (!target.key?.id) {
      archiveNote = TEXT.noStanzaId;
      return null;
    }
    const archived = archivedContent(m, target.key.id);
    if (!archived) {
      archiveNote = TEXT.noArchivedCopy;
      return null;
    }
    const again = readAudioSticker(archived);
    if (!again?.audio) {
      archiveNote = fill(TEXT.archivedNoClip, { wrapper: again?.wrapped ? TEXT.wrapperOnly : '' });
      return null;
    }
    archiveNote = TEXT.archivedHasClip;
    return again;
  };

  if (!isAudioDownloadable(half?.audio)) {
    const again = fromArchive();
    if (again) {
      half = again;
      source = TEXT.archive;
    }
  }

  const owner = await m.isOwner;
  const seen = (extra) => (owner
    ? fill(TEXT.seenDiagnostic, { source, shape: describeStickerShape(target.content), extra: extra ? ` · ${extra}` : '' })
    : '');

  if (!half?.sticker && !half?.audio) {
    return m.reply(fill(TEXT.iCannotSeeA, { seen: seen() }));
  }

  const fetchAudio = async (node) => {
    if (!isAudioDownloadable(node)) return null;
    try {
      const buf = await downloadStickerAudio(node, target.key);
      return buf?.length ? buf : null;
    } catch (err) {
      downloadError = String(err?.message || err || TEXT.downloadFailed);
      return null;
    }
  };

  let buffer = await fetchAudio(half?.audio);

  // The quoted copy still had a usable-looking clip and the download failed
  // anyway (expired URL, blanked key). Try the archive once before refusing.
  if (!buffer && source !== TEXT.archive) {
    const again = fromArchive();
    if (again?.audio) {
      const retried = await fetchAudio(again.audio);
      if (retried) {
        buffer = retried;
        half = again;
        source = TEXT.archive;
      }
    }
  }

  // Some clients carry the Opus track inside the sticker payload itself.
  if (!buffer && half?.sticker) {
    const webp = await downloadStickerBuffer(half.sticker, target.key).catch(() => null);
    if (webp) buffer = extractEmbeddedOgg(webp);
  }

  if (!buffer) {
    // Three different failures used to share one line, which made a device
    // report impossible to act on: no clip attached, or a clip we could not
    // fetch. Say which.
    if (half?.audio) {
      return m.reply(fill(TEXT.couldNotDownloadThat, { seen: seen(downloadError) }));
    }
    if (archiveNote === 'no archived copy of that stanza') {
      return m.reply(
        fill(TEXT.iCannotReachThe, { seen: seen(archiveNote) })
      );
    }
    if (archiveNote.startsWith('archived copy has no clip')) {
      const wrapped = archiveNote.includes('wrapper only');
      return m.reply(wrapped ? fill(TEXT.thatIsASound, { seen: seen(archiveNote) }) : fill(TEXT.iFoundNoClip, { seen: seen(archiveNote) }));
    }
    return m.reply(fill(TEXT.thatStickerHasNo, { seen: seen(archiveNote) }));
  }

  const track = await transcodeAudio(buffer);
  if (!track.ok) return m.reply(track.reason);

  await sock.sendMessage(m.from, {
    audio: track.buffer,
    mimetype: SOUND_STICKER_LIMITS.audioMimetype,
    ptt: !!voice,
    ...(voice ? {} : { fileName: 'sound-sticker.ogg' }),
  }, { quoted: m });

  return null;
}

/** Image + a separate sound → one sound sticker. */
async function runStitch({ sock, m, target, selfImage, maxSeconds }) {
  const image = await downloadImage(target, m);
  if (!image) return m.reply(TEXT.couldNotDownloadThat2);

  const link = await findSound(m, selfImage);
  if (!link.ok) return m.reply(link.reason);

  const sound = await downloadLinkedAudio(link, m);
  if (!sound.ok) return m.reply(sound.reason);

  const probe = await probeMedia(sound.buffer);
  if (!probe.ok) return m.reply(probe.reason);
  if (!probe.hasAudio) return m.reply(TEXT.thatSoundHasNo);
  if (Number.isFinite(maxSeconds) && probe.seconds > maxSeconds + 0.5) {
    return m.reply(fill(TEXT.thatSoundIsS, { seconds: probe.seconds.toFixed(1), maxSeconds: maxSeconds }));
  }

  const parts = await buildStickerFromParts({ image, audio: sound.buffer, maxSeconds });
  if (!parts.ok) return m.reply(parts.reason);

  const result = await sendSoundStickerParts(sock, m.from, {
    webp: parts.webp,
    audio: parts.audio,
    seconds: parts.seconds,
    isAnimated: false,
    quoted: m.quoted
      ? { key: m.quoted.key, message: m.quoted.message }
      : { key: m.key, message: m.message },
  });
  if (!result.ok) return m.reply(result.reason);
  return null;
}

/** Pair a standalone image/sticker and audio by the same sender in one chat. */
async function runPair({ sock, m, target, maxSeconds, prefix }) {
  const imagePart = ['imageMessage', 'stickerMessage'].includes(target.type);
  const audioPart = ['audioMessage', 'pttMessage'].includes(target.type);
  if (!imagePart && !audioPart) {
    return m.reply(fill(TEXT.replyToA, { prefix }));
  }

  let media;
  try {
    media = await target.download();
  } catch (error) {
    return m.reply(fill(TEXT.couldNotDownloadThat3, { part: imagePart ? TEXT.imageSticker : TEXT.audioPart, error: error.message }));
  }
  if (!media?.length) return m.reply(fill(TEXT.thatIsEmptyOr, { part: imagePart ? TEXT.imageSticker : TEXT.audioPart }));
  if (media.length > SOUND_STICKER_LIMITS.maxInputBytes) return m.reply(TEXT.thatFileIsToo);

  const now = Date.now();
  for (const [key, pair] of pendingPairs) {
    if (pair.expiresAt <= now) pendingPairs.delete(key);
  }
  const key = `${m.from}:${m.sender}`;
  const pair = pendingPairs.get(key) || { expiresAt: now + PAIR_TTL_MS };
  pair.expiresAt = now + PAIR_TTL_MS;
  if (imagePart) pair.image = media;
  if (audioPart) pair.audio = media;

  if (!pair.image || !pair.audio) {
    pendingPairs.delete(key);
    while (pendingPairs.size >= MAX_PENDING_PAIRS) pendingPairs.delete(pendingPairs.keys().next().value);
    pendingPairs.set(key, pair);
    return m.reply(fill(TEXT.savedTheNowReply, { part: imagePart ? TEXT.imageSticker : TEXT.audioPart, otherPart: imagePart ? TEXT.audioPart : TEXT.imageSticker, prefix }));
  }

  // Remove before encoding/sending so retries cannot accidentally create duplicates.
  pendingPairs.delete(key);
  const probe = await probeMedia(pair.audio);
  if (!probe.ok) return m.reply(probe.reason);
  if (!probe.hasAudio) return m.reply(TEXT.thatFileHasNo);

  const parts = await buildStickerFromParts({ image: pair.image, audio: pair.audio, maxSeconds });
  if (!parts.ok) return m.reply(parts.reason);
  const result = await sendSoundStickerParts(sock, m.from, {
    webp: parts.webp,
    audio: parts.audio,
    seconds: parts.seconds,
    isAnimated: false,
    quoted: { key: target.key, message: target.content },
  });
  if (!result.ok) return m.reply(result.reason);
  return m.reply(fill(TEXT.soundStickerCreatedFrom, { botName: brand.name }));
}

export default {
  name: 'saudio',
  aliases: ['ssticker', 'soundsticker', 'audiosticker', 'asticker'],
  category: 'media',
  description: TEXT.description,
  cooldown: 8000,

  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const first = String(args[0] || '').toLowerCase();
    const mode = MODES[first] || null;

    const selfImage = m.type === 'imageMessage';
    const target = m.quoted
      ? { key: m.quoted.key, content: m.quoted.message, type: m.quoted.type, download: () => m.quoted.download() }
      : { key: m.key, content: m.message, type: m.type, download: () => m.download() };
    const isVideo = target.type === 'videoMessage';
    const requested = Number(first);
    const maxSeconds = Number.isFinite(requested) && requested > 0
      ? Math.round(requested)
      : null;

    const sticker = readAudioSticker(target.content);
    const isSoundSticker = !!sticker?.audio || target.type === 'audioStickerMessage';
    const isPlainSticker = target.type === 'stickerMessage' || (!!sticker && !sticker.audio);
    const isImage = target.type === 'imageMessage';
    const isAudio = target.type === 'audioMessage' || target.type === 'pttMessage';

    if (mode === 'pair') return runPair({ sock, m, target, maxSeconds, prefix: p });

    
    if (mode === 'extract' || mode === 'voice' || (!mode && (isSoundSticker || isPlainSticker))) {
      if (!isSoundSticker && !isPlainSticker) {
        return m.reply(fill(TEXT.replyToA2, { prefix: p }));
      }
      return runExtract({ sock, m, target, sticker, voice: mode === 'voice' });
    }

    
    if (mode === 'stitch' || (!mode && (isImage || selfImage))) {
      if (!isImage && !selfImage) {
        return m.reply(fill(TEXT.replyToAn, { prefix: p }));
      }
      return runStitch({ sock, m, target, selfImage, maxSeconds });
    }

    
    if (isVideo) {
      const secondsField = Number(m.quoted?.msg?.seconds || m.msg?.seconds || 0);
      if (Number.isFinite(maxSeconds) && secondsField > maxSeconds + 1) {
        return m.reply(fill(TEXT.thatClipIsAbout, { seconds: secondsField, maxSeconds: maxSeconds }));
      }

      let media;
      try {
        media = await target.download();
      } catch (err) {
        return m.reply(fill(TEXT.couldNotDownloadThat4, { error: err.message }));
      }
      if (!media?.length) return m.reply(fill(TEXT.replyToA3, { animatedMaxSeconds: SOUND_STICKER_LIMITS.animatedMaxSeconds, prefix: p }));
      if (media.length > SOUND_STICKER_LIMITS.maxInputBytes) {
        return m.reply(TEXT.thatVideoIsToo);
      }

      const probe = await probeMedia(media);
      if (!probe.ok) return m.reply(probe.reason);
      if (Number.isFinite(maxSeconds) && probe.seconds > maxSeconds + 0.5) {
        return m.reply(fill(TEXT.thatClipIsS, { seconds: probe.seconds.toFixed(1), maxSeconds: maxSeconds }));
      }
      if (!probe.hasAudio) {
        return m.reply(TEXT.thatVideoHasNo);
      }

      const result = await sendSoundSticker(sock, m.from, {
        media,
        isVideo: true,
        quoted: m.quoted ? { key: m.quoted.key, message: m.quoted.message } : { key: m.key, message: m.message },
        maxSeconds,
      });

      if (!result.ok) return m.reply(result.reason);
      return m.reply(fill(TEXT.soundStickerSentS, { botName: brand.name, seconds: probe.seconds.toFixed(1) }));
    }

    
    if (isAudio) {
      return m.reply(fill(TEXT.thatIsAudioOn, { prefix: p }));
    }

    return m.reply(usage(p));
  },
};
