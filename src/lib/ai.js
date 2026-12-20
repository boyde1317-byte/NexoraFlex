// ai.js — AI conversation state, reply gating, group automation, persona
// helpers and chat memory (merged from aiConversationSession, aiReplyGate,
// aiChatControl, aiQuote, aiGroupAutomation, aiapis, chatMemory).
import fs from 'fs';
import path from 'path';
import { buildFakeStickerPackQuote } from './waUtils.js';
import { getOutgoingKeys, dropOutgoing } from './socket.js';
import { getAiClient } from '../assets/aiClient.js';

// ---- conversation sessions ----
const sessions = new Map();

function comparableJid(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/:\d+(?=@|$)/, '');
}

function phonePart(value) {
  return comparableJid(value).split('@')[0].replace(/\D/g, '');
}

function identityCandidates(value) {
  if (Array.isArray(value)) return value.flatMap(identityCandidates);
  if (!value || typeof value !== 'object') return [value];
  return [value.id, value.jid, value.phoneNumber, value.lid, value.phone_number]
    .filter(Boolean);
}

export function sameAiParticipant(left, right) {
  return identityCandidates(left).some((leftCandidate) => identityCandidates(right).some((rightCandidate) => {
    const a = comparableJid(leftCandidate);
    const b = comparableJid(rightCandidate);
    if (!a || !b) return false;
    if (a === b) return true;
    const an = phonePart(a);
    const bn = phonePart(b);
    return Boolean(an && bn && an === bn);
  }));
}

function sessionKey(botScope, chatJid) {
  return `${String(botScope || 'main')}:${String(chatJid || '')}`;
}

/** Start or replace the active AI owner for one chat. */
export function startAiSession({ botScope = 'main', chatJid, starterJid, conversationKey, participantMetadata } = {}) {
  if (!chatJid || !starterJid) return null;
  const now = Date.now();
  const session = {
    botScope: String(botScope || 'main'),
    chatJid: String(chatJid),
    starterJid: String(starterJid),
    conversationKey: conversationKey || null,
    participantMetadata: participantMetadata || null,
    startedAt: now,
    lastActivityAt: now,
  };
  sessions.set(sessionKey(botScope, chatJid), session);
  return { ...session };
}

/** Return the session for a chat until explicitly cleared or replaced. */
export function getActiveAiSession(botScope, chatJid) {
  const session = sessions.get(sessionKey(botScope, chatJid));
  return session ? { ...session } : null;
}

/** Return starter metadata for identity-aware conversation context. */
export function getAiSessionForSender(botScope, chatJid, senderJid) {
  const session = getActiveAiSession(botScope, chatJid);
  if (!session || !sameAiParticipant(
    [session.starterJid, session.participantMetadata],
    senderJid,
  )) return null;
  return session;
}

/** Record activity without expiring the chat or restricting participants. */
export function touchAiSession(botScope, chatJid) {
  const session = getActiveAiSession(botScope, chatJid);
  if (!session) return null;
  const updated = { ...session, lastActivityAt: Date.now() };
  sessions.set(sessionKey(botScope, chatJid), updated);
  return { ...updated };
}

export function clearAiSession(botScope, chatJid) {
  sessions.delete(sessionKey(botScope, chatJid));
}

export function clearAiSessions() {
  sessions.clear();
}

// ---- group reply gate ----
function collectContextInfos(value, contexts = [], seen = new WeakSet(), depth = 0) {
  if (!value || typeof value !== 'object' || depth > 8 || seen.has(value)) return contexts;
  if (Buffer.isBuffer(value) || ArrayBuffer.isView(value)) return contexts;
  seen.add(value);

  if (value.contextInfo && typeof value.contextInfo === 'object') {
    contexts.push(value.contextInfo);
  }

  for (const child of Object.values(value)) {
    collectContextInfos(child, contexts, seen, depth + 1);
  }
  return contexts;
}

/** True when the incoming group message mentions or replies to this bot. */
export function isAddressedToBot({ rawMessage, message, botJid, text, botName = 'Nexora' } = {}) {
  if (!botJid) return false;

  const contexts = [
    ...collectContextInfos(rawMessage?.message),
    ...collectContextInfos(message?.msg),
    ...collectContextInfos(message?.message),
  ];
  const mentions = [
    ...(Array.isArray(message?.mentionedJid) ? message.mentionedJid : []),
    ...contexts.flatMap((context) => Array.isArray(context.mentionedJid) ? context.mentionedJid : []),
  ];

  if (mentions.some((jid) => sameAiParticipant(jid, botJid))) return true;

  // Some people address the bot by name instead of using WhatsApp's mention
  // picker. Treat only a leading name as an explicit address, not any message
  // that happens to mention Nexora in passing.
  const escapedName = String(botName || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (escapedName && new RegExp(`^\\s*(?:(?:hey|hi|yo)\\s+)?@?${escapedName}(?=$|[\\s,:.!?])`, 'i').test(String(text || ''))) {
    return true;
  }

  const quote = message?.quoted;
  if (quote?.fromMe === true || quote?.key?.fromMe === true) return true;

  const quotedSenders = [
    quote?.sender,
    quote?.participant,
    quote?.key?.participant,
  ].filter(Boolean);
  if (quotedSenders.some((jid) => sameAiParticipant(jid, botJid))) return true;

  return contexts.some((context) => (
    context.quotedMessage
    && context.participant
    && sameAiParticipant(context.participant, botJid)
  ));
}

/** Group auto-replies are allowed only when the message explicitly addresses the bot. */
export function canAutoReplyInGroup({ addressedToBot } = {}) {
  return Boolean(addressedToBot);
}

// ---- chat control ----
export function disableAiForChat({
  m,
  db,
  botScope = 'main',
  getActiveAiSession,
  clearAiSession,
  clearConversation,
} = {}) {
  const chatJid = m?.from;
  const senderJid = m?.sender;
  if (!chatJid || !senderJid) return false;

  const scope = String(botScope || 'main');
  const activeSession = getActiveAiSession(scope, chatJid);
  const fallbackConversationKey = m.isGroup
    ? `group:${chatJid}:user:${senderJid}`
    : `dm:${senderJid}`;

  if (activeSession?.conversationKey) clearConversation(activeSession.conversationKey);
  if (fallbackConversationKey !== activeSession?.conversationKey) {
    clearConversation(fallbackConversationKey);
  }
  clearAiSession(scope, chatJid);

  if (m.isGroup) db.setGroup(chatJid, { chatbot: false });
  else db.setUser(senderJid, { chatbot: false });

  return true;
}

// ---- quote strip ----
export function aiQuoted(m, kind = 'default') {
  return buildFakeStickerPackQuote({
    name: '𝗡𝗘𝗫𝗢𝗥𝗔 𝗔𝗟𝗣𝗛𝗔',
    publisher: '𝗡𝗘𝗫𝗢𝗥𝗔 𝗔𝗟𝗣𝗛𝗔',
    description: '𝗡𝗘𝗫𝗢𝗥𝗔 𝗔𝗟𝗣𝗛𝗔',
  });
}

// ---- group automation ----
const RULES_KEY = 'aiGroupRules';
const MAX_RULES_PER_GROUP = 8;
const MAX_THRESHOLD = 1_000_000;
const MAX_SWEEP = 200;
const ACTIONS = new Set(['leave', 'autoread', 'clear-chat']);
const CONDITIONS = new Set(['message-count', 'spam']);
const spamTracker = new Map();

function cleanJid(jid) {
  return typeof jid === 'string' && jid.endsWith('@g.us') ? jid : null;
}

function normalizeRule(rule) {
  if (!rule || typeof rule !== 'object') return null;
  const threshold = Number(rule.threshold);
  const action = String(rule.action || '').toLowerCase();
  const condition = String(rule.condition || 'message-count').toLowerCase();
  const normalizedThreshold = condition === 'spam' && rule.threshold === undefined ? 1 : threshold;
  if (!Number.isInteger(normalizedThreshold) || normalizedThreshold < 1 || normalizedThreshold > MAX_THRESHOLD) return null;
  if (!ACTIONS.has(action)) return null;
  if (!CONDITIONS.has(condition)) return null;
  return {
    id: String(rule.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    threshold: normalizedThreshold,
    action,
    condition,
    value: action === 'autoread' ? rule.value !== false : undefined,
    count: Math.max(0, Number.isInteger(Number(rule.count)) ? Number(rule.count) : 0),
    enabled: rule.enabled !== false,
    fired: rule.fired === true,
    createdAt: rule.createdAt || new Date().toISOString(),
    firedAt: rule.firedAt || null,
    lastError: rule.lastError || null,
  };
}

function readRules(db) {
  const stored = db.getSettings()?.[RULES_KEY];
  if (!stored || typeof stored !== 'object') return {};
  return Object.fromEntries(Object.entries(stored).map(([jid, rules]) => [
    jid,
    Array.isArray(rules) ? rules.map(normalizeRule).filter(Boolean).slice(0, MAX_RULES_PER_GROUP) : [],
  ]));
}

function saveRules(db, rules) {
  db.setSettings({ [RULES_KEY]: rules });
}

export function getGroupRules(db, jid) {
  const groupJid = cleanJid(jid);
  if (!groupJid) return [];
  return readRules(db)[groupJid] || [];
}

export function addGroupRule(db, jid, { threshold, action, value = true, condition = 'message-count' }) {
  const groupJid = cleanJid(jid);
  const rule = normalizeRule({ threshold, action, value, condition, count: 0, enabled: true, fired: false });
  if (!groupJid || !rule) return { ok: false, error: 'Invalid group rule.' };
  const rules = readRules(db);
  const current = rules[groupJid] || [];
  if (current.length >= MAX_RULES_PER_GROUP) {
    return { ok: false, error: `This group already has the maximum of ${MAX_RULES_PER_GROUP} rules.` };
  }
  current.push(rule);
  rules[groupJid] = current;
  saveRules(db, rules);
  return { ok: true, rule };
}

export function clearGroupRules(db, jid) {
  const groupJid = cleanJid(jid);
  if (!groupJid) return false;
  const rules = readRules(db);
  delete rules[groupJid];
  saveRules(db, rules);
  return true;
}

export function formatGroupRules(db, jid) {
  const rules = getGroupRules(db, jid);
  if (!rules.length) return 'No AI group automations are configured here.';
  return rules.map((rule, index) => {
    const action = rule.action === 'leave'
      ? 'leave the group'
      : rule.action === 'clear-chat' ? 'clear my recent messages' : `turn auto-read ${rule.value ? 'on' : 'off'}`;
    const trigger = rule.condition === 'spam' ? 'when spam-like flooding is detected' : `at ${rule.threshold} messages`;
    const state = rule.fired ? 'fired' : rule.enabled ? 'armed' : 'disabled';
    return `${index + 1}. ${trigger}: ${action} — ${rule.count}/${rule.threshold} (${state})`;
  }).join('\n');
}

function setChatAutoRead(db, jid, enabled) {
  const settings = db.getSettings();
  const overrides = settings.autoReadChats && typeof settings.autoReadChats === 'object'
    ? { ...settings.autoReadChats }
    : {};
  overrides[jid] = enabled;
  db.setSettings({ autoReadChats: overrides });
}

export async function applyGroupAction({ db, sock, jid, action, value = true }) {
  const groupJid = cleanJid(jid);
  if (!groupJid) throw new Error('This action requires a WhatsApp group.');
  if (action === 'autoread') {
    setChatAutoRead(db, groupJid, value);
    return `auto-read ${value ? 'ON' : 'OFF'}`;
  }
  if (action === 'leave') {
    await sock.groupLeave(groupJid);
    return 'left the group';
  }
  if (action === 'clear-chat') {
    const batch = getOutgoingKeys(groupJid).slice(-MAX_SWEEP);
    const deleted = [];
    for (const key of batch) {
      try {
        await sock.sendMessage(groupJid, { delete: key });
        deleted.push(key.id);
      } catch (_) { /* too old, already gone, or unavailable */ }
    }
    dropOutgoing(groupJid, deleted);
    return `cleared ${deleted.length} recent bot message${deleted.length === 1 ? '' : 's'}`;
  }
  throw new Error(`Unsupported group action: ${action}`);
}

function normalizeSpamText(body) {
  return String(body || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 500);
}

function looksLikeMalformedPayload(rawMessage) {
  if (!rawMessage || typeof rawMessage !== 'object') return false;
  try {
    // Oversized envelopes are a useful defensive signal for crash-payload
    // floods, while normal text/media messages remain far below this bound.
    return JSON.stringify(rawMessage).length > 120_000;
  } catch (_) {
    return true;
  }
}

function detectsSpam(jid, sender, body, rawMessage, now = Date.now()) {
  const key = `${jid}:${sender}`;
  const text = normalizeSpamText(body);
  const prior = spamTracker.get(key) || { times: [], messages: [] };
  prior.times = prior.times.filter((timestamp) => now - timestamp < 8_000);
  prior.messages = prior.messages.filter((item) => now - item.at < 20_000);
  prior.times.push(now);
  if (text) prior.messages.push({ text, at: now });
  spamTracker.set(key, prior);
  if (spamTracker.size > 500) {
    for (const [entryKey, entry] of spamTracker) {
      if (!entry.times.length && !entry.messages.length) spamTracker.delete(entryKey);
    }
  }
  const sameMessageCount = text
    ? prior.messages.filter((item) => item.text === text).length
    : 0;
  return prior.times.length >= 5 || sameMessageCount >= 3 || looksLikeMalformedPayload(rawMessage);
}

/** Evaluate one incoming group message. Safe to call fire-and-forget. */
export async function evaluateGroupRules({ db, sock, jid, sender, body, rawMessage, fromMe = false }) {
  const groupJid = cleanJid(jid);
  if (!groupJid || !sock) return;
  const rules = getGroupRules(db, groupJid);
  if (!rules.length) return;

  const settings = readRules(db);
  const liveRules = settings[groupJid] || [];
  let changed = false;
  for (const rule of liveRules) {
    if (!rule.enabled || rule.fired) continue;
    if (rule.condition === 'spam') {
      if (fromMe || !sender || !detectsSpam(groupJid, sender, body, rawMessage)) continue;
      rule.count += 1;
    } else {
      rule.count += 1;
    }
    changed = true;
    if (rule.count < rule.threshold) continue;

    try {
      if (rule.action === 'autoread') {
        await applyGroupAction({ db, sock, jid: groupJid, action: rule.action, value: rule.value });
      } else if (rule.action === 'leave') {
        await applyGroupAction({ db, sock, jid: groupJid, action: rule.action });
      }
      rule.fired = true;
      rule.firedAt = new Date().toISOString();
      rule.lastError = null;
    } catch (error) {
      rule.lastError = String(error?.message || error).slice(0, 240);
      // Keep the rule armed so a transient WhatsApp/API error can be retried.
      console.warn(`[AI GROUP RULE] ${rule.action} failed for ${groupJid}:`, rule.lastError);
    }
  }
  if (changed) saveRules(db, settings);
}

export function getAllowedActions() {
  return [...ACTIONS];
}

// ---- persona helpers ----
const GROQ_MODEL = () => process.env.GROQ_MODEL || 'openai/gpt-oss-120b';

async function generate(messages, systemInstruction) {
  const ai = getAiClient();
  const contents = messages.map((message) => ({
    role: message.role === 'assistant' || message.role === 'model' ? 'model' : 'user',
    parts: [{ text: String(message.content || '') }],
  }));
  const response = await ai.models.generateContent({
    model: GROQ_MODEL(),
    contents,
    config: { systemInstruction },
  });
  const text = response?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text)
    .filter(Boolean)
    .join('\n')
    .trim();
  if (!text) throw new Error('Groq returned no answer');
  return text;
}

/** Islamic AI chat — returns { reply, sources[] } for the existing command. */
export async function muslimAi(query) {
  const reply = await generate(
    [{ role: 'user', content: query }],
    'You are a careful Islamic studies assistant. Answer respectfully and accurately. ' +
    'When citing Quran or Hadith, name the surah, collection, or reference when you know it. ' +
    'Do not invent citations. Keep the answer concise and useful.',
  );
  return { reply, sources: [] };
}

/** Feel-better chat — preserves the existing messages-based interface. */
export async function feelBetter(messages) {
  return generate(
    messages,
    'You are a compassionate, empathetic support listener. Respond warmly and practically, ' +
    'without pretending to be a doctor or therapist. If the user may be in immediate danger, ' +
    'encourage contacting local emergency services or a trusted person. Keep replies human and concise.',
  );
}

// ---- chat memory (file-backed: data/chatMemory.json) ----
const DATA_DIR = path.resolve(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'chatMemory.json');
export const MAX_TURNS = Math.max(2, parseInt(process.env.NEXORA_MEMORY_TURNS || '12', 10));
export const TTL_MS = Math.max(1, parseInt(process.env.NEXORA_MEMORY_TTL_MIN || '30', 10)) * 60_000;

/** key → [{ role: 'user'|'assistant', text, ts }] */
let store = {};
let saveTimer = null;

function load() {
  try {
    if (fs.existsSync(FILE)) store = JSON.parse(fs.readFileSync(FILE, 'utf-8'));
  } catch (_) { store = {}; }
}

function persistSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(FILE + '.tmp', JSON.stringify(store), 'utf-8');
      fs.renameSync(FILE + '.tmp', FILE);
    } catch (err) { console.error('[chatMemory] persist failed:', err.message); }
  }, 800);
}

function fresh(key) {
  const turns = store[key] || [];
  if (!turns.length) return [];
  // Idle TTL: drop the thread once it has gone quiet
  if (Date.now() - (turns[turns.length - 1]?.ts || 0) > TTL_MS) {
    store[key] = []; persistSoon(); // expired — start fresh on disk too
    return [];
  }
  return turns;
}

/**
 * Get the live turns for a persona+user key.
 * @returns {{role:'user'|'assistant', text:string}[]}
 */
export function getHistory(key) {
  return fresh(key);
}

/** Append one turn (role: 'user' | 'assistant'). Prunes to the window. */
export function pushTurn(key, role, text) {
  if (!key || !text) return;
  if (!store[key] || !fresh(key).length) store[key] = [];
  store[key].push({ role, text: String(text), ts: Date.now() });
  if (store[key].length > MAX_TURNS) store[key] = store[key].slice(-MAX_TURNS);
  persistSoon();
}

/** Wipe a persona+user thread (`.simi reset`). */
export function forget(key) {
  if (store[key]) { delete store[key]; persistSoon(); }
}

/** Gemini-API `contents` shape from the stored history + a new user turn. */
export function geminiContents(key, newText) {
  const turns = fresh(key);
  const contents = turns.map(t => ({
    role: t.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: t.text }],
  }));
  if (newText != null) contents.push({ role: 'user', parts: [{ text: newText }] });
  return contents;
}

load();
