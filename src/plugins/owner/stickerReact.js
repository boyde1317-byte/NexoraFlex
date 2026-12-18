import crypto from 'node:crypto';

import { annotateSticker } from '../../lib/stickerAnnotation.js';
import {
  readAudioSticker,
  isAudioDownloadable,
  downloadStickerAudio,
  downloadStickerBuffer,
  extractEmbeddedOgg,
  sendSoundStickerParts,
} from '../../lib/soundSticker.js';
import { isAnimatedSticker } from '../../lib/stickerMedia.js';

// Edit text here
const TEXT = {
  description: "Save and send native sticker annotations; use .unrstc to remove recorded reactions.",
};

import {
  MAX_REACTION_STICKERS,
  deleteReactionSticker,
  hashSticker,
  listReactionStickers,
  resetReactionStickers,
  takeSentReactions,
  trackSentReaction,
  upsertReactionSticker,
} from '../../lib/stickerReactStore.js';

export const MAX_REACTIONS_PER_COMMAND = 10;

function usage(prefix = '.') {
  return [
    `*.rstc* — send saved sticker reactions on a replied-to message`,
    `*.rstc add [name]* — save the replied-to normal or audio sticker`,
    `*.rstc list* — list saved reactions`,
    `*.rstc del <name>* — delete one`,
    `*.rstc reset* — delete all`,
    `*.rstc [count] [random]* — send up to ${MAX_REACTIONS_PER_COMMAND} reactions`,
    `*.unrstc* — remove this bot's reactions from the replied-to message`,
    '',
    `_Example: reply to a message with ${prefix}rstc 3 random_`,
  ].join('\n');
}

function sourceMessage(m) {
  if (m.quoted?.message) return m.quoted;
  if (m.message) return m;
  return null;
}

function parentTarget(m) {
  return m.quoted?.key?.id ? m.quoted : null;
}

function parseSendArgs(args = []) {
  let count = 1;
  let random = false;
  for (const arg of args) {
    if (/^\d+$/.test(arg)) count = Number(arg);
    if (arg.toLowerCase() === 'random') random = true;
  }
  return { count: Math.max(1, Math.min(MAX_REACTIONS_PER_COMMAND, count)), random };
}

export function selectReactionStickers(entries, { count = 1, random = false } = {}) {
  const available = [...entries];
  if (random) {
    for (let i = available.length - 1; i > 0; i -= 1) {
      const j = crypto.randomInt(i + 1);
      [available[i], available[j]] = [available[j], available[i]];
    }
  }
  return available.slice(0, Math.min(count, available.length));
}

async function extractSticker(source) {
  const sound = readAudioSticker(source.message);
  if (sound?.sticker) {
    const webp = await downloadStickerBuffer(sound.sticker, source.key).catch(() => null);
    let audio = sound.audio && isAudioDownloadable(sound.audio)
      ? await downloadStickerAudio(sound.audio, source.key).catch(() => null)
      : null;
    if (!audio && webp) audio = extractEmbeddedOgg(webp);
    if (!webp) throw new Error('The sticker image could not be downloaded. It may have expired.');
    if (sound.audio || audio) {
      if (!audio) throw new Error('The audio half could not be downloaded. Ask the sender to resend it.');
      return { kind: 'audio', webp, audio, seconds: sound.audio?.seconds || null };
    }
    return { kind: 'sticker', webp, audio: null, seconds: null };
  }

  if (source.type !== 'stickerMessage') throw new Error('Reply to a normal sticker or audio sticker.');
  const webp = await source.download();
  if (!webp?.length) throw new Error('The sticker could not be downloaded. It may have expired.');
  return { kind: 'sticker', webp, audio: null, seconds: null };
}

async function saveSticker(m, args) {
  const source = sourceMessage(m);
  if (!source) return m.reply.error('Reply to a normal sticker or audio sticker to save it.');
  const media = await extractSticker(source);
  const requestedName = args.join(' ').trim();
  const hash = hashSticker(media.webp, media.audio);
  const id = `rstc-${hash.slice(0, 10)}`;
  const name = (requestedName || id).slice(0, 48);
  const result = upsertReactionSticker({
    id,
    name,
    kind: media.kind,
    webpBase64: media.webp.toString('base64'),
    audioBase64: media.audio?.toString('base64') || null,
    seconds: media.seconds,
    hash,
    createdAt: Date.now(),
  });
  if (!result.created) return m.reply.warn(`That sticker is already saved as *${result.entry.name}*.`);
  return m.reply.success(`Saved ${media.kind === 'audio' ? 'audio ' : ''}sticker reaction *${name}* (${listReactionStickers().length}/${MAX_REACTION_STICKERS}).`);
}

function listText() {
  const entries = listReactionStickers();
  if (!entries.length) return 'No sticker reactions saved. Reply to a sticker with *.rstc add [name]*.';
  return ['Saved sticker reactions:', ...entries.map((entry, index) => `${index + 1}. *${entry.name}* — ${entry.kind}`), '', `Use *.rstc <count>* to send up to ${MAX_REACTIONS_PER_COMMAND}.`].join('\n');
}

async function sendReaction(sock, chat, target, entry) {
  const webp = Buffer.from(entry.webpBase64, 'base64');
  if (!webp.length) throw new Error(`Saved sticker *${entry.name}* is empty.`);
  if (entry.kind === 'audio' && entry.audioBase64) {
    const result = await sendSoundStickerParts(sock, chat, {
      webp,
      audio: Buffer.from(entry.audioBase64, 'base64'),
      seconds: entry.seconds,
      isAnimated: await isAnimatedSticker(webp),
      parentKey: target.key,
    });
    if (!result.ok) throw new Error(result.reason);
    return result.messageId;
  }
  const generated = await annotateSticker(sock, chat, { parentKey: target.key, sticker: webp });
  return generated.key.id;
}

async function sendReactions(sock, m, args) {
  const target = parentTarget(m);
  if (!target) return m.reply.error('Reply to the message you want to annotate with *.rstc*.');
  const entries = listReactionStickers();
  if (!entries.length) return m.reply.error('No sticker reactions saved. Reply to a sticker with *.rstc add [name]* first.');
  const selection = selectReactionStickers(entries, parseSendArgs(args));
  let sent = 0;
  for (const entry of selection) {
    try {
      const id = await sendReaction(sock, m.from, target, entry);
      trackSentReaction({ chat: m.from, id, parentId: target.key.id });
      sent += 1;
    } catch (error) {
      console.error('[RSTC] reaction send failed:', error);
    }
  }
  if (!sent) return m.reply.error('No sticker reaction could be sent.');
  return m.reply.success(`Sent ${sent} sticker reaction${sent === 1 ? '' : 's'} on the replied-to message.`);
}

export async function removeReactions(sock, m) {
  const target = parentTarget(m);
  if (!target) return m.reply.error('Reply to a message with *.unrstc* to remove this bot\'s sticker reactions.');
  const sent = takeSentReactions(m.from, target.key.id);
  let removed = 0;
  for (const item of sent) {
    try {
      await sock.sendMessage(m.from, { delete: { remoteJid: m.from, fromMe: true, id: item.id } });
      removed += 1;
    } catch (error) {
      console.error('[UNRSTC] delete failed:', error);
    }
  }
  return m.reply.success(removed ? `Removed ${removed} recorded sticker reaction${removed === 1 ? '' : 's'}.` : 'No recorded sticker reactions were found for that message.');
}

export default {
  name: 'rstc',
  aliases: ['reactsticker', 'stickerreact'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  execute: async ({ sock, m, args, prefix }) => {
    const [subcommand, ...rest] = args;
    const sub = String(subcommand || '').toLowerCase();
    try {
      if (sub === 'add' || sub === 'set' || sub === 'save') return await saveSticker(m, rest);
      if (sub === 'list' || sub === 'ls') return await m.reply.success(listText());
      if (sub === 'del' || sub === 'delete' || sub === 'remove') {
        if (!rest.length) return m.reply.error(`Usage: ${prefix || '.'}rstc del <name>`);
        return m.reply.success(deleteReactionSticker(rest.join(' ')) ? 'Sticker reaction deleted.' : 'No saved sticker matched that name.');
      }
      if (sub === 'reset' || sub === 'clear') {
        const removed = resetReactionStickers();
        return m.reply.success(`Deleted ${removed} saved sticker reaction${removed === 1 ? '' : 's'}.`);
      }
      if (sub === 'auto') return m.reply.warn('Automatic reactions are intentionally not enabled. Use *.rstc* on a specific replied-to message to avoid a global message hook.');
      if (!sub || /^\d+$/.test(sub) || sub === 'random') return await sendReactions(sock, m, args);
      return m.reply.info(usage(prefix || '.'));
    } catch (error) {
      console.error('[RSTC] command failed:', error);
      return m.reply.error(error.message || 'Sticker reaction failed.');
    }
  },
};
