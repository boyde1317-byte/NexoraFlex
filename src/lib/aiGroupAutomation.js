/**
 * aiGroupAutomation.js — persistent, allowlisted group rules controlled by .ai.
 *
 * Rules are intentionally data-only. The AI command may configure these rules,
 * but runtime execution never evaluates model-generated JavaScript or commands.
 */

const RULES_KEY = 'aiGroupRules';
const MAX_RULES_PER_GROUP = 8;
const MAX_THRESHOLD = 1_000_000;
const MAX_SWEEP = 200;
const ACTIONS = new Set(['leave', 'autoread', 'clear-chat']);
const CONDITIONS = new Set(['message-count', 'spam']);
const spamTracker = new Map();
import { getOutgoingKeys, dropOutgoing } from './outgoingCache.js';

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
