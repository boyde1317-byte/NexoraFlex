/**
 * aiGroupAutomation.js — persistent, allowlisted group rules controlled by .ai.
 *
 * Rules are intentionally data-only. The AI command may configure these rules,
 * but runtime execution never evaluates model-generated JavaScript or commands.
 */

const RULES_KEY = 'aiGroupRules';
const MAX_RULES_PER_GROUP = 8;
const MAX_THRESHOLD = 1_000_000;
const ACTIONS = new Set(['leave', 'autoread']);

function cleanJid(jid) {
  return typeof jid === 'string' && jid.endsWith('@g.us') ? jid : null;
}

function normalizeRule(rule) {
  if (!rule || typeof rule !== 'object') return null;
  const threshold = Number(rule.threshold);
  const action = String(rule.action || '').toLowerCase();
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > MAX_THRESHOLD) return null;
  if (!ACTIONS.has(action)) return null;
  return {
    id: String(rule.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    threshold,
    action,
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

export function addGroupRule(db, jid, { threshold, action, value = true }) {
  const groupJid = cleanJid(jid);
  const rule = normalizeRule({ threshold, action, value, count: 0, enabled: true, fired: false });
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
      : `turn auto-read ${rule.value ? 'on' : 'off'}`;
    const state = rule.fired ? 'fired' : rule.enabled ? 'armed' : 'disabled';
    return `${index + 1}. At ${rule.threshold} messages: ${action} — ${rule.count}/${rule.threshold} (${state})`;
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
  throw new Error(`Unsupported group action: ${action}`);
}

/** Evaluate one incoming group message. Safe to call fire-and-forget. */
export async function evaluateGroupRules({ db, sock, jid }) {
  const groupJid = cleanJid(jid);
  if (!groupJid || !sock) return;
  const rules = getGroupRules(db, groupJid);
  if (!rules.length) return;

  const settings = readRules(db);
  const liveRules = settings[groupJid] || [];
  let changed = false;
  for (const rule of liveRules) {
    if (!rule.enabled || rule.fired) continue;
    rule.count += 1;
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
