import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { generateWAMessageContent, generateWAMessageFromContent, downloadMediaMessage } from 'baileys';

import { db } from '../database/db.js';
import { loadMessage, loadMessageWithBody, loadMessageCandidates } from './crmStore.js';
import { readAudioSticker, downloadStickerAudio } from './soundSticker.js';

// --- sticker media conversion (was stickerMedia.js) ---

const execFileAsync = promisify(execFile);

async function runFfmpeg(args) {
  await execFileAsync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], {
    maxBuffer: 1024 * 1024,
  });
}

export async function isAnimatedSticker(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) return false;

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nexora-sticker-'));
  const input = path.join(tempDir, 'sticker.webp');
  try {
    await fs.writeFile(input, buffer);
    try {
      const { stdout } = await execFileAsync('ffprobe', [
        '-v', 'error',
        '-select_streams', 'v:0',
        '-show_entries', 'stream=nb_frames,duration',
        '-of', 'default=noprint_wrappers=1:nokey=1',
        input,
      ], { maxBuffer: 256 * 1024 });
      const values = stdout.trim().split(/\s+/).map(Number);
      if (values.some((value) => Number.isFinite(value) && value > 1.01)) return true;
    } catch {
      // Fall through to the WebP container marker check.
    }

    const header = buffer.toString('latin1');
    return header.includes('ANIM') || header.includes('ANMF');
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function stickerToMedia(buffer, { force = null } = {}) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error('The sticker is empty or could not be downloaded.');
  }

  const animated = await isAnimatedSticker(buffer);
  const outputType = force || (animated ? 'video' : 'image');
  if (!['image', 'video'].includes(outputType)) {
    throw new Error('Unsupported sticker output type.');
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nexora-sticker-'));
  const input = path.join(tempDir, 'sticker.webp');
  const output = path.join(tempDir, outputType === 'video' ? 'sticker.mp4' : 'sticker.png');

  try {
    await fs.writeFile(input, buffer);
    if (outputType === 'video') {
      await runFfmpeg([
        '-i', input,
        '-an',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
        '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        output,
      ]);
    } else {
      await runFfmpeg(['-i', input, '-frames:v', '1', '-vf', 'format=rgba', output]);
    }

    const result = await fs.readFile(output);
    return {
      buffer: result,
      type: outputType,
      animated,
      mimetype: outputType === 'video' ? 'video/mp4' : 'image/png',
      fileName: outputType === 'video' ? 'nexora-sticker.mp4' : 'nexora-sticker.png',
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

export function getStickerTarget(message) {
  if (message?.type === 'stickerMessage') return message;
  if (message?.quoted?.type === 'stickerMessage') return message.quoted;
  return null;
}

// --- sticker annotation (was stickerAnnotation.js) ---
// associationType 11 = STICKER_ANNOTATION: paints the sticker on the parent
// message where supported, renders as a normal sticker elsewhere.

export const STICKER_ANNOTATION = 11;

export async function toStickerWebp(input) {
  if (!input || !input.length) throw new TypeError('Sticker source image is required');
  const { default: sharp } = await import('sharp');
  return await sharp(Buffer.from(input))
    .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 80 })
    .toBuffer();
}

export function buildAnnotationMessage({ stickerMessage, parentKey, associationType = STICKER_ANNOTATION } = {}) {
  if (!stickerMessage) throw new TypeError('An uploaded stickerMessage is required');
  if (!parentKey?.id) throw new TypeError('parentMessageKey with an id is required');

  return {
    messageContextInfo: {
      messageAssociation: { associationType, parentMessageKey: parentKey },
    },
    stickerMessage,
  };
}

export async function annotateWithSticker(sock, jid, { parentKey, image, quoted } = {}) {
  const webp = await toStickerWebp(image);
  return annotateSticker(sock, jid, { parentKey, sticker: webp, quoted });
}

export async function annotateSticker(sock, jid, { parentKey, sticker, quoted } = {}) {
  if (!sticker?.length) throw new TypeError('Sticker bytes are required');

  // relayMessage alone cannot encrypt/host media; upload first.
  const content = await generateWAMessageContent(
    { sticker: Buffer.from(sticker), mimetype: 'image/webp' },
    { upload: sock.waUploadToServer }
  );
  if (!content?.stickerMessage) throw new Error('Sticker upload produced no stickerMessage');

  const message = buildAnnotationMessage({ stickerMessage: content.stickerMessage, parentKey });
  const generated = generateWAMessageFromContent(jid, message, {
    ...(sock.user?.id ? { userJid: sock.user.id } : {}),
    ...(quoted ? { quoted } : {}),
  });

  await sock.relayMessage(jid, generated.message, { messageId: generated.key.id });
  return generated;
}

// --- sticker -> command mapping (was stickerCommand.js) ---
// Stored under db.data.stickerCommands; hash prefers fileSha256 over mediaKey.

function commandStore() {
  if (!db.data.stickerCommands) db.data.stickerCommands = {};
  return db.data.stickerCommands;
}

function hashFromProto(stickerMsg) {
  if (!stickerMsg) return null;
  const raw = stickerMsg.fileSha256 ?? stickerMsg.mediaKey ?? null;
  if (!raw) return null;
  return Buffer.isBuffer(raw) ? raw.toString('base64') : String(raw);
}

export function getStickerHash(m) {
  if (!m?.message) return null;
  const msg = m.message;
  const stickerMsg =
    msg.stickerMessage ??
    msg.documentWithCaptionMessage?.message?.stickerMessage ??
    null;
  return hashFromProto(stickerMsg);
}

export function getQuotedStickerHash(m) {
  return hashFromProto(m?.quoted?.message?.stickerMessage ?? null);
}

export function addStickerCommand(stickerHash, command, addedBy) {
  if (!stickerHash || !command) return false;
  const cmd = command.toLowerCase().replace(/^\./, '');
  commandStore()[stickerHash] = { command: cmd, addedBy, addedAt: Date.now() };
  db.save();
  return true;
}

export function deleteStickerCommand(stickerHash) {
  if (!stickerHash) return false;
  const s = commandStore();
  if (!s[stickerHash]) return false;
  delete s[stickerHash];
  db.save();
  return true;
}

export function getStickerCommand(stickerHash) {
  if (!stickerHash) return null;
  return commandStore()[stickerHash] ?? null;
}

export function checkStickerCommand(m) {
  const hash = getStickerHash(m);
  if (!hash) return null;
  return commandStore()[hash]?.command ?? null;
}

export function listStickerCommands() {
  return Object.entries(commandStore()).map(([hash, data]) => ({
    shortHash: hash.slice(0, 10) + '...',
    command: data.command,
    addedBy: data.addedBy,
    addedAt: data.addedAt,
  }));
}

export function findByCommand(commandName) {
  const target = commandName.toLowerCase().replace(/^\./, '');
  for (const [hash, data] of Object.entries(commandStore())) {
    if (data.command === target) return { hash, ...data };
  }
  return null;
}

// --- reaction sticker store (was stickerReactStore.js) ---

export const MAX_REACTION_STICKERS = 20;
export const MAX_SENT_REACTIONS = 100;

const REACTION_SETTINGS_KEY = 'stickerReactions';

function cleanReactionEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (!entry.id || !entry.webpBase64) return null;
  return {
    id: String(entry.id),
    name: String(entry.name || entry.id).slice(0, 48),
    kind: entry.kind === 'audio' ? 'audio' : 'sticker',
    webpBase64: String(entry.webpBase64),
    audioBase64: entry.kind === 'audio' && entry.audioBase64 ? String(entry.audioBase64) : null,
    seconds: Number.isFinite(Number(entry.seconds)) ? Math.max(1, Math.min(60, Number(entry.seconds))) : null,
    hash: String(entry.hash || ''),
    createdAt: Number(entry.createdAt) || Date.now(),
  };
}

function readReactionStore() {
  const settings = db.getSettings();
  const raw = settings[REACTION_SETTINGS_KEY] || {};
  return {
    entries: Array.isArray(raw.entries) ? raw.entries.map(cleanReactionEntry).filter(Boolean).slice(0, MAX_REACTION_STICKERS) : [],
    sent: Array.isArray(raw.sent) ? raw.sent.filter((item) => item?.chat && item?.id).slice(-MAX_SENT_REACTIONS) : [],
  };
}

function writeReactionStore(store) {
  db.setSettings({
    [REACTION_SETTINGS_KEY]: {
      entries: store.entries.slice(0, MAX_REACTION_STICKERS),
      sent: store.sent.slice(-MAX_SENT_REACTIONS),
    },
  });
}

export function hashSticker(webp, audio = null) {
  const hash = crypto.createHash('sha256');
  hash.update(webp);
  if (audio) hash.update(audio);
  return hash.digest('hex');
}

export function listReactionStickers() {
  return readReactionStore().entries;
}

export function findReactionSticker(selector) {
  const value = String(selector || '').trim().toLowerCase();
  if (!value) return null;
  return readReactionStore().entries.find((entry) => entry.id.toLowerCase() === value || entry.name.toLowerCase() === value) || null;
}

export function upsertReactionSticker(entry) {
  const candidate = cleanReactionEntry(entry);
  if (!candidate) throw new TypeError('A valid sticker entry is required');
  const store = readReactionStore();
  const duplicate = store.entries.find((item) => item.hash && item.hash === candidate.hash);
  if (duplicate) return { entry: duplicate, created: false };
  const index = store.entries.findIndex((item) => item.id === candidate.id || item.name.toLowerCase() === candidate.name.toLowerCase());
  if (index >= 0) store.entries.splice(index, 1);
  store.entries = [...store.entries.slice(-(MAX_REACTION_STICKERS - 1)), candidate];
  writeReactionStore(store);
  return { entry: candidate, created: true };
}

export function deleteReactionSticker(selector) {
  const store = readReactionStore();
  const value = String(selector || '').trim().toLowerCase();
  const before = store.entries.length;
  store.entries = store.entries.filter((entry) => entry.id.toLowerCase() !== value && entry.name.toLowerCase() !== value);
  if (store.entries.length !== before) writeReactionStore(store);
  return before !== store.entries.length;
}

export function resetReactionStickers() {
  const store = readReactionStore();
  const removed = store.entries.length;
  store.entries = [];
  writeReactionStore(store);
  return removed;
}

export function trackSentReaction({ chat, id, parentId }) {
  if (!chat || !id || !parentId) return;
  const store = readReactionStore();
  store.sent.push({ chat: String(chat), id: String(id), parentId: String(parentId), sentAt: Date.now() });
  writeReactionStore(store);
}

export function takeSentReactions(chat, parentId) {
  const store = readReactionStore();
  const matches = store.sent.filter((item) => item.chat === chat && item.parentId === parentId);
  store.sent = store.sent.filter((item) => !(item.chat === chat && item.parentId === parentId));
  if (matches.length) writeReactionStore(store);
  return matches;
}

export function clearSentReactions() {
  const store = readReactionStore();
  store.sent = [];
  writeReactionStore(store);
}

// --- automatic sticker reactions (replace emoji reactions everywhere) ---
// Every bot emoji reaction (m.react, cosmetics lifecycle, direct
// sock.sendMessage({ react }) in plugins) is intercepted at the socket
// wrapper and routed here: a random saved .rstc sticker is annotated on
// the target message instead. Emoji is only the fallback when no sticker
// is saved or the annotation fails. An empty emoji (clear reaction)
// stays a clear, and also removes the last auto sticker on that message.
// Lifecycle reacts (processing -> success) replace the previous auto
// sticker instead of stacking annotations.
const lastAutoReaction = new Map(); // `${jid}:${parentId}` -> sent message id
const MAX_AUTO_REACTION_KEYS = 500;

export async function reactWithStickerOrEmoji(sock, jid, key, emoji, sendEmoji, deps = {}) {
  const list = deps.listReactionStickers || listReactionStickers;
  const annotate = deps.annotateSticker || annotateSticker;
  const trackKey = key?.id ? `${jid}:${key.id}` : null;

  const clearPrevious = async () => {
    if (!trackKey || !lastAutoReaction.has(trackKey)) return;
    const prevId = lastAutoReaction.get(trackKey);
    lastAutoReaction.delete(trackKey);
    try {
      await sock.sendMessage(jid, { delete: { remoteJid: jid, fromMe: true, id: prevId } });
    } catch (_) { /* already gone */ }
  };

  if (!emoji) {
    await clearPrevious();
    return sendEmoji();
  }
  let entries = [];
  try { entries = list() || []; } catch (_) { entries = []; }
  if (!entries.length || !key?.id) return sendEmoji();

  const entry = entries[Math.floor(Math.random() * entries.length)];
  try {
    const webp = Buffer.from(entry.webpBase64, 'base64');
    if (!webp.length) throw new Error('Saved sticker is empty');
    const generated = await annotate(sock, jid, { parentKey: key, sticker: webp });
    await clearPrevious();
    if (trackKey && generated?.key?.id) {
      if (lastAutoReaction.size >= MAX_AUTO_REACTION_KEYS) {
        lastAutoReaction.delete(lastAutoReaction.keys().next().value);
      }
      lastAutoReaction.set(trackKey, generated.key.id);
      try { trackSentReaction({ chat: jid, id: generated.key.id, parentId: key.id }); } catch (_) {}
    }
    return generated;
  } catch (_) {
    return sendEmoji();
  }
}

// --- audio sticker link lookup (was audioStickerLink.js) ---
// Two-hop lookup: quoted image -> its contextInfo.stanzaId -> the sound.
// Quoted copies may lose contextInfo, so fall back to the CRM archive.

const ENVELOPES = new Set([
  'ephemeralMessage',
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
  'documentWithCaptionMessage',
  'editedMessage',
  'groupStatusMessageV2',
  'spoilerMessage',
]);

const PROTOCOL_KEYS = new Set([
  'messageContextInfo',
  'senderKeyDistributionMessage',
  'deviceSentMessage',
]);

const MEDIA_KEYS = [
  'audioStickerMessage',
  'stickerMessage',
  'imageMessage',
  'videoMessage',
  'audioMessage',
  'pttMessage',
  'documentMessage',
];

export function unwrapMessageContent(content) {
  let node = content;
  for (let depth = 0; node && typeof node === 'object' && depth < 6; depth++) {
    const key = Object.keys(node).find((k) => ENVELOPES.has(k));
    if (!key) return node;
    node = node[key]?.message ?? null;
  }
  return null;
}

export function describeContent(content) {
  const node = unwrapMessageContent(content);
  if (!node || typeof node !== 'object') return { type: '', node: null };
  const keys = Object.keys(node).filter((k) => !PROTOCOL_KEYS.has(k));
  const type = keys.find((k) => MEDIA_KEYS.includes(k))
    || keys.find((k) => k.endsWith('Message'))
    || keys[0]
    || '';
  return { type, node: type ? node[type] ?? null : null };
}

export function quotedStanzaIdOf(content) {
  const { node } = describeContent(content);
  if (!node || typeof node !== 'object') return null;
  const ctx = node.contextInfo
    || node?.message?.stickerMessage?.contextInfo
    || null;
  return ctx?.stanzaId || null;
}

export function archivedContent(m, id) {
  if (!id) return null;
  const chat = m?.from;
  // Prefer the newest complete archived body: a later duplicate row can
  // have a stripped body and hide a sound sticker. Retry without chat for LID JIDs.
  const candidates = [
    ...(chat ? loadMessageCandidates(id, chat) : []),
    ...loadMessageCandidates(id),
  ];
  const sound = candidates.find((message) => readAudioSticker(message?.message)?.audio);
  const stored = sound
    || (chat ? loadMessageWithBody(id, chat) : null)
    || loadMessageWithBody(id)
    || (chat ? loadMessage(id, chat) : null)
    || loadMessage(id);
  return stored?.message || null;
}

export async function resolveLinkedAudio(m) {
  const quoted = m?.quoted;
  if (!quoted?.key?.id) {
    return {
      ok: false,
      reason: 'Reply to an image that was itself a reply to the sound.',
    };
  }

  const live = quoted.message ? unwrapMessageContent(quoted.message) : null;
  const archived = unwrapMessageContent(archivedContent(m, quoted.key.id));

  let stanzaId = null;
  for (const candidate of [live, archived]) {
    if (!candidate) continue;
    stanzaId = quotedStanzaIdOf(candidate);
    if (stanzaId) break;
  }

  if (!stanzaId) {
    return {
      ok: false,
      reason: 'That image is not a reply to a sound. Reply to the sound with the image first, then reply to the image with .saudio',
    };
  }

  const content = archivedContent(m, stanzaId);
  if (!content) {
    return {
      ok: false,
      reason: 'I cannot find the sound that image replies to any more. Send the sound again and reply to it with the image.',
    };
  }

  const { type, node } = describeContent(content);
  return { ok: true, stanzaId, type, node, content };
}

export async function downloadLinkedAudio(link, m) {
  if (!link?.ok) return { ok: false, reason: link?.reason || 'No sound found.' };

  const key = { id: link.stanzaId, remoteJid: m?.from };
  const sticker = readAudioSticker(link.content);

  try {
    if (sticker?.audio) {
      const buf = await downloadStickerAudio(sticker.audio, key);
      if (buf) return { ok: true, buffer: buf };
      return { ok: false, reason: 'That sound sticker has expired — its audio is no longer downloadable.' };
    }

    if (link.type === 'audioMessage' || link.type === 'pttMessage' || link.type === 'videoMessage') {
      const buf = await downloadMediaMessage(
        { message: link.content, key: { id: link.stanzaId, remoteJid: m?.from } },
        'buffer',
        {}
      );
      if (buf?.length) return { ok: true, buffer: buf };
      return { ok: false, reason: 'That sound has expired — it is no longer downloadable.' };
    }
  } catch (err) {
    return { ok: false, reason: `Could not download that sound: ${err.message}` };
  }

  if (sticker && !sticker.audio) {
    return { ok: false, reason: 'That sticker has no sound. Reply to the audio you want, not a plain sticker.' };
  }
  return { ok: false, reason: 'The message that image replies to has no sound in it.' };
}
