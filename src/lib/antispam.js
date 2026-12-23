// Smart anti-spam: per-sender wave / duplicate / virtex detection.
// Tracking is keyed by chat+sender only, so a busy group with many
// people chatting can never trigger it — only one person flooding can.
import { fill } from '../../config/strings.js';

// Edit text here
const TEXT = {
  removed: '🚫 *Spam removed* — {user} sent a {reason} wave. {count} message(s) deleted from the start{reported}.',
  reportedPart: ', reported to WhatsApp',
  cannotKick: '⚠️ Spam deleted and reported, but {user} could not be removed (WhatsApp refused — creator, or the bot is not admin).',
};

export const SPAM_LIMITS = {
  waveCount: 8,        // messages in waveWindowMs = clear wave
  waveWindowMs: 10000,
  repeatCount: 18,     // messages in repeatWindowMs = repeated waves
  repeatWindowMs: 60000,
  duplicateCount: 4,   // same text repeated in duplicateWindowMs
  duplicateWindowMs: 30000,
  borderlineCount: 6,  // fast human: delete excess + strike only
  borderlineWindowMs: 8000,
  virtexLength: 10000,
  virtexLines: 1000,
};

const tracker = new Map(); // `${jid}:${sender}` -> [{key, ts, hash}]
const MAX_SENDERS = 500;
const MAX_ENTRIES = 60;
const KEEP_MS = 60000;

function hashBody(body) {
  const norm = String(body || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (norm.length < 2) return '';
  let h = 0;
  for (let i = 0; i < norm.length; i += 1) h = ((h << 5) - h + norm.charCodeAt(i)) | 0;
  return `${norm.length}:${h}`;
}

// Virtex / crash-payload shape check. Shape only — payload is never
// echoed back anywhere.
export function isVirtex(body) {
  const text = String(body || '');
  if (!text) return false;
  if (text.length >= SPAM_LIMITS.virtexLength) return true;
  let lines = 1;
  for (let i = 0; i < text.length; i += 1) if (text[i] === '\n') lines += 1;
  if (lines >= SPAM_LIMITS.virtexLines) return true;
  if (text.length >= 1000) {
    const combining = (text.match(/\p{M}/gu) || []).length;
    const zeroWidth = (text.match(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g) || []).length;
    if (combining > 500 && combining / text.length > 0.25) return true;
    if (zeroWidth > 500) return true;
    if (/(.)\1{2000,}/su.test(text)) return true;
  }
  return false;
}

// Record one message from a sender and judge it.
// Returns { level: 'none'|'borderline'|'clear', reason, waveKeys }
export function trackSpam(jid, sender, { key, body, now = Date.now() } = {}) {
  const k = `${jid}:${sender}`;
  let entries = (tracker.get(k) || []).filter((e) => now - e.ts < KEEP_MS);
  entries.push({ key, ts: now, hash: hashBody(body) });
  if (entries.length > MAX_ENTRIES) entries = entries.slice(-MAX_ENTRIES);
  tracker.set(k, entries);
  if (tracker.size > MAX_SENDERS) {
    for (const [key2, arr] of tracker) {
      if (!arr.length || now - arr[arr.length - 1].ts > KEEP_MS) tracker.delete(key2);
    }
  }

  const waveKeys = entries.map((e) => e.key).filter(Boolean);
  const inWindow = (ms) => entries.filter((e) => now - e.ts < ms).length;

  if (isVirtex(body)) return { level: 'clear', reason: 'virtex', waveKeys };
  if (inWindow(SPAM_LIMITS.waveWindowMs) >= SPAM_LIMITS.waveCount) {
    return { level: 'clear', reason: 'flood', waveKeys };
  }
  if (inWindow(SPAM_LIMITS.repeatWindowMs) >= SPAM_LIMITS.repeatCount) {
    return { level: 'clear', reason: 'repeated flood waves', waveKeys };
  }
  const hash = entries[entries.length - 1].hash;
  if (hash) {
    const dupes = entries.filter(
      (e) => e.hash === hash && now - e.ts < SPAM_LIMITS.duplicateWindowMs,
    ).length;
    if (dupes >= SPAM_LIMITS.duplicateCount) {
      return { level: 'clear', reason: 'duplicate spam', waveKeys };
    }
  }
  if (inWindow(SPAM_LIMITS.borderlineWindowMs) >= SPAM_LIMITS.borderlineCount) {
    return { level: 'borderline', reason: 'flooding', waveKeys };
  }
  return { level: 'none', reason: '', waveKeys };
}

export function resetSpam(jid, sender) {
  tracker.delete(`${jid}:${sender}`);
}

// Clear-case enforcement: delete the whole wave from the start, report
// to WhatsApp (fork reportSpam, best-effort), then block (private) or
// kick regardless of admin status (group; WhatsApp may refuse creator).
export async function enforceSpam(sock, { jid, sender, verdict, isGroup }) {
  let deleted = 0;
  for (const key of verdict.waveKeys) {
    try {
      await sock.sendMessage(jid, { delete: key });
      deleted += 1;
    } catch (_) { /* already gone / no rights */ }
  }

  // Report fallback chain (fork r27 spam-report socket): reportSpam
  // needs a captured reporting_tag and throws without one, so fall back
  // to reportContact, then reportUser. NEVER reportGroup — it leaves
  // the group after success.
  let reported = false;
  const reportTarget = isGroup ? jid : sender;
  const attempts = [
    () => sock.reportSpam?.(reportTarget, { maxMessages: 5 }),
    () => sock.reportContact?.(sender, verdict.waveKeys),
    () => sock.reportUser?.(sender, 'spam'),
  ];
  for (const attempt of attempts) {
    if (reported) break;
    try {
      const res = await attempt();
      if (res !== undefined && res?.success !== false) reported = true;
    } catch (_) { /* try next in chain — never fake a report */ }
  }

  const num = String(sender).split('@')[0].split(':')[0];
  if (!isGroup) {
    let blocked = false;
    try {
      await sock.updateBlockStatus(sender, 'block');
      blocked = true;
    } catch (_) { /* block refused */ }
    resetSpam(jid, sender);
    return { deleted, reported, blocked, kicked: false };
  }

  let kicked = false;
  try {
    const res = await sock.groupParticipantsUpdate(jid, [sender], 'remove');
    const status = Array.isArray(res) ? String(res[0]?.status ?? '200') : '200';
    kicked = status === '200';
  } catch (_) { /* creator / bot not admin — handled below */ }
  resetSpam(jid, sender);

  const notice = kicked
    ? fill(TEXT.removed, {
      user: `@${num}`, reason: verdict.reason, count: deleted,
      reported: reported ? TEXT.reportedPart : '',
    })
    : fill(TEXT.cannotKick, { user: `@${num}` });
  await sock.sendMessage(jid, { text: notice, mentions: [sender] }).catch(() => {});
  return { deleted, reported, blocked: false, kicked };
}
