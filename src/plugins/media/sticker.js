import { Sticker, StickerTypes } from 'wa-sticker-formatter';

import brand from '../../../config/brand.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import {
  readAudioSticker,
  isAudioDownloadable,
  downloadStickerAudio,
  downloadStickerBuffer,
  extractEmbeddedOgg,
  sendSoundStickerParts,
} from '../../lib/soundSticker.js';
import { archivedContent } from '../../lib/stickers.js';
import { isAnimatedSticker } from '../../lib/stickers.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Convert image/video to sticker or rebrand a sticker, keeping a sound sticker\'s sound. Options: crop, emoji, custom pack name.',
  theSoundStickerImage: 'The sound sticker image could not be downloaded.',
  theSoundStickerAudio: 'The sound sticker audio could not be downloaded; it may have expired.',
  noMediaFoundSend: '*No media* — send/reply image, video or sticker with `{prefix}sticker`. Pack: `{prefix}packname My Pack`',
  stickerLabFooter: 'NEXORA • Sticker Lab',
  listStickers: '📋 List Stickers',
  deleteSticker: '🗑️ Delete Sticker',
  rebrandingSticker: 'Rebranding sticker',
  converting: 'Converting animated sticker',
  converting2: 'Converting sticker',
  theMediaIsEmpty: 'The media is empty or could not be downloaded.',
  failed: 'Failed to create sticker: {error}',
};

/**
 * `.sticker` / `.s` converts images and videos into stickers. When the input
 * is already a sticker, it is rebuilt with the requested pack and author so
 * the sticker is rebranded instead of rejected.
 */
const CROP_KEYWORDS = ['crop', 'circle', 'rounded'];
const STRETCH_KEYWORDS = ['stretch', 'full', 'contain'];

function parseArgs(args) {
  const result = {
    packName: null,
    authorName: null,
    cropMode: StickerTypes.FULL,
    emoji: null,
  };

  for (const arg of args) {
    const lower = arg.toLowerCase();

    if (arg.startsWith('--author=')) {
      result.authorName = arg.slice(9);
      continue;
    }
    if (arg.startsWith('--') && arg.length > 2) {
      result.authorName = arg.slice(2);
      continue;
    }
    if (result.authorName) { result.authorName += ` ${arg}`; continue; }
    if (arg.startsWith('--pack=')) {
      result.packName = arg.slice(7);
      continue;
    }
    if (arg.startsWith('--emoji=')) {
      result.emoji = arg.slice(8);
      continue;
    }
    if (CROP_KEYWORDS.includes(lower)) {
      result.cropMode = StickerTypes.CROPPED;
      continue;
    }
    if (STRETCH_KEYWORDS.includes(lower) && lower !== 'full') {
      result.cropMode = StickerTypes.FULL;
      continue;
    }
    if (/^\p{Extended_Pictographic}$/u.test(arg) && !result.emoji) {
      result.emoji = arg;
      continue;
    }

    if (!result.packName) result.packName = arg;
    else result.packName += ` ${arg}`;
  }

  return result;
}

const MEDIA_TYPES = ['imageMessage', 'videoMessage', 'stickerMessage'];

const soundInput = (message, key, sound) => ({ message, type: 'soundStickerMessage', sound, key });

export function getInput(m) {
  const directSound = readAudioSticker(m.message);
  if (directSound?.audio) return soundInput(m, m.key, directSound);
  if (MEDIA_TYPES.includes(m.type)) return { message: m, type: m.type, key: m.key };
  if (!m.quoted) return null;

  const quotedSound = readAudioSticker(m.quoted.message);

  // An audio node at all means the sender meant a sound sticker, even when the
  // clip's route is already dead: downloadSoundParts then refuses out loud
  // instead of the quote quietly becoming a silent sticker.
  if (quotedSound?.audio) return soundInput(m.quoted, m.quoted.key, quotedSound);

  // A quoted sound sticker very often comes back with the clip stripped.
  // downloadSoundParts consults the archive too, but only after this decision
  // has been made, so the choice between sound and silent has to look there
  // first. A quote that never had a sticker node simply gets nothing back.
  if (m.quoted.key?.id) {
    const archived = readAudioSticker(archivedContent(m, m.quoted.key.id));
    if (archived?.audio) return soundInput(m.quoted, m.quoted.key, archived);
  }

  // Sticker-ness by shape, not by type string: a quoted type can arrive as a
  // protocol key (messageContextInfo) with the real content beside it.
  if (quotedSound?.sticker) return { message: m.quoted, type: 'stickerMessage', key: m.quoted.key };
  if (MEDIA_TYPES.includes(m.quoted.type)) return { message: m.quoted, type: m.quoted.type, key: m.quoted.key };
  return null;
}

async function downloadSoundParts(input, m) {
  let sound = input.sound;
  const key = input.key || {};
  let webp = sound?.sticker ? await downloadStickerBuffer(sound.sticker, key).catch(() => null) : null;
  let audio = sound?.audio && isAudioDownloadable(sound.audio)
    ? await downloadStickerAudio(sound.audio, key).catch(() => null)
    : null;
  if (!audio && webp) audio = extractEmbeddedOgg(webp);

  if ((!webp || !audio) && key.id) {
    const archivedSound = readAudioSticker(archivedContent(m, key.id));
    if (archivedSound) {
      sound = archivedSound;
      webp = await downloadStickerBuffer(sound.sticker, key).catch(() => null);
      audio = sound.audio && isAudioDownloadable(sound.audio)
        ? await downloadStickerAudio(sound.audio, key).catch(() => null)
        : null;
      if (!audio && webp) audio = extractEmbeddedOgg(webp);
    }
  }

  if (!webp) throw new Error(TEXT.theSoundStickerImage);
  if (!audio) throw new Error(TEXT.theSoundStickerAudio);
  return { webp, audio, seconds: sound.audio?.seconds || null };
}

export default {
  name: 'sticker',
  aliases: ['s', 'wm', 'pack'],
  category: 'media',
  description: TEXT.description,
  cooldown: 4000,
  execute: async ({ sock, m, args, prefix, db }) => {
    const p = prefix || '.';
    const input = getInput(m);

    if (!input) {
      return await mixedCard(sock, m.from, {
        text: fill(TEXT.noMediaFoundSend, { prefix: p }),
        footer: TEXT.stickerLabFooter,
      }, [
        { kind: 'action', label: TEXT.listStickers, cmd: `${p}liststicker` },
        { kind: 'action', label: TEXT.deleteSticker, cmd: `${p}delsticker` },
      ], { quoted: m });
    }

    const parsed = parseArgs(args);
    const packName = parsed.packName || db?.getSessionSettings(sock)?.stickerPack || brand.name;
    const authorName = parsed.authorName || db?.getSessionSettings(sock)?.stickerAuthor || brand.creator;
    const isVideo = input.type === 'videoMessage';
    const isSoundSticker = input.type === 'soundStickerMessage';
    const isRebrand = input.type === 'stickerMessage' || isSoundSticker;
    const progress = new DownloadProgress(sock, m.from, m, { intervalMs: 3000 });

    try {
      await progress.start(isRebrand ? TEXT.rebrandingSticker : isVideo ? TEXT.converting : TEXT.converting2);
      if (isSoundSticker) {
        const parts = await downloadSoundParts(input, m);
        const branded = await new Sticker(parts.webp, {
          pack: packName,
          author: authorName,
          type: parsed.cropMode,
          quality: 50,
          ...(parsed.emoji ? { categories: [parsed.emoji] } : {}),
        }).toBuffer();
        const result = await sendSoundStickerParts(sock, m.from, {
          webp: branded,
          audio: parts.audio,
          seconds: parts.seconds,
          isAnimated: await isAnimatedSticker(branded),
          quoted: { key: m.key, message: m.message },
        });
        if (!result.ok) throw new Error(result.reason);
        await progress.done('');
        return;
      }

      const mediaBuffer = await input.message.download();
      if (!mediaBuffer?.length) throw new Error(TEXT.theMediaIsEmpty);
      const sticker = new Sticker(mediaBuffer, {
        pack: packName,
        author: authorName,
        type: parsed.cropMode,
        quality: isVideo ? 50 : 70,
        ...(parsed.emoji ? { categories: [parsed.emoji] } : {}),
      });
      const stickerBuffer = await sticker.toBuffer();
      await progress.done('');
      await sock.sendMessage(m.from, { sticker: stickerBuffer }, { quoted: m });
    } catch (err) {
      console.error('[PLUGIN ERROR] sticker conversion failed:', err);
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  },
};
