import crypto from 'node:crypto';

import { db } from '../database/db.js';

export const MAX_REACTION_STICKERS = 20;
export const MAX_SENT_REACTIONS = 100;

const SETTINGS_KEY = 'stickerReactions';

function cleanEntry(entry) {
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

function readStore() {
  const settings = db.getSettings();
  const raw = settings[SETTINGS_KEY] || {};
  return {
    entries: Array.isArray(raw.entries) ? raw.entries.map(cleanEntry).filter(Boolean).slice(0, MAX_REACTION_STICKERS) : [],
    sent: Array.isArray(raw.sent) ? raw.sent.filter((item) => item?.chat && item?.id).slice(-MAX_SENT_REACTIONS) : [],
  };
}

function writeStore(store) {
  db.setSettings({
    [SETTINGS_KEY]: {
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
  return readStore().entries;
}

export function findReactionSticker(selector) {
  const value = String(selector || '').trim().toLowerCase();
  if (!value) return null;
  return readStore().entries.find((entry) => entry.id.toLowerCase() === value || entry.name.toLowerCase() === value) || null;
}

export function upsertReactionSticker(entry) {
  const candidate = cleanEntry(entry);
  if (!candidate) throw new TypeError('A valid sticker entry is required');
  const store = readStore();
  const duplicate = store.entries.find((item) => item.hash && item.hash === candidate.hash);
  if (duplicate) return { entry: duplicate, created: false };
  const index = store.entries.findIndex((item) => item.id === candidate.id || item.name.toLowerCase() === candidate.name.toLowerCase());
  if (index >= 0) store.entries.splice(index, 1);
  store.entries = [...store.entries.slice(-(MAX_REACTION_STICKERS - 1)), candidate];
  writeStore(store);
  return { entry: candidate, created: true };
}

export function deleteReactionSticker(selector) {
  const store = readStore();
  const value = String(selector || '').trim().toLowerCase();
  const before = store.entries.length;
  store.entries = store.entries.filter((entry) => entry.id.toLowerCase() !== value && entry.name.toLowerCase() !== value);
  if (store.entries.length !== before) writeStore(store);
  return before !== store.entries.length;
}

export function resetReactionStickers() {
  const store = readStore();
  const removed = store.entries.length;
  store.entries = [];
  writeStore(store);
  return removed;
}

export function trackSentReaction({ chat, id, parentId }) {
  if (!chat || !id || !parentId) return;
  const store = readStore();
  store.sent.push({ chat: String(chat), id: String(id), parentId: String(parentId), sentAt: Date.now() });
  writeStore(store);
}

export function takeSentReactions(chat, parentId) {
  const store = readStore();
  const matches = store.sent.filter((item) => item.chat === chat && item.parentId === parentId);
  store.sent = store.sent.filter((item) => !(item.chat === chat && item.parentId === parentId));
  if (matches.length) writeStore(store);
  return matches;
}

export function clearSentReactions() {
  const store = readStore();
  store.sent = [];
  writeStore(store);
}
