// Dedicated session management system v2.
// Supervisor: state machine, health scoring, repair ladder, creds vault,
// circuit breaker, metrics persistence, owner alerts only on real death.
import fs from 'fs';
import path from 'path';
import { listSessions, respawnSession, notifyStatus } from './sessionManager.js';
import { config } from '../../config/index.js';

const TICK_MS = 15000;
const STUCK_MS = 180000;        // reconnecting this long -> repair ladder
const DOWN_ALERT_MS = 300000;   // alert owner after 5min down
const MAX_REPAIRS_PER_HOUR = 6; // circuit breaker per session

const sessions = new Map(); // phone -> record
let timer = null, backupAt = 0;

function extrasRoot() { return path.resolve(config.sessionPath, 'extras'); }
function metricsPath() { return path.resolve(config.sessionPath, 'session-metrics.json'); }

function record(phone) {
  if (!sessions.has(phone)) sessions.set(phone, {
    phone, state: 'unknown', since: Date.now(), history: [],
    repairs: [], alerted: false, drops: 0, uptimeMs: 0, lastTick: Date.now(),
  });
  return sessions.get(phone);
}

function transition(r, state) {
  if (r.state === state) return;
  if (r.state === 'online') r.uptimeMs += Date.now() - r.since;
  if (state !== 'online' && r.state === 'online') r.drops++;
  r.state = state; r.since = Date.now(); r.alerted = false;
  r.history.push({ at: Date.now(), state });
  if (r.history.length > 100) r.history.splice(0, r.history.length - 100);
}

function health(r, s) {
  let score = 100;
  const hourAgo = Date.now() - 3600000;
  score -= r.history.filter(e => e.at > hourAgo && e.state !== 'online').length * 8;
  if (s.status !== 'online') score -= 40;
  score -= Math.min(20, (s.reconnectAttempts || 0) * 4);
  if (s.lastIncomingAt && Date.now() - s.lastIncomingAt > 3600000) score -= 5;
  return Math.max(0, score);
}

// Creds vault: rotating backups + integrity restore
function vaultCreds() {
  try {
    const root = extrasRoot();
    if (!fs.existsSync(root)) return;
    for (const phone of fs.readdirSync(root)) {
      const dir = path.join(root, phone);
      if (!fs.statSync(dir).isDirectory()) continue;
      const creds = path.join(dir, 'creds.json');
      if (!fs.existsSync(creds)) continue;
      let valid = true;
      try { const c = JSON.parse(fs.readFileSync(creds, 'utf8')); valid = !!(c.me?.id || c.registered); } catch { valid = false; }
      if (!valid) {
        for (const bak of ['creds.json.bak1', 'creds.json.bak2', 'creds.json.bak']) {
          const p = path.join(dir, bak);
          if (!fs.existsSync(p)) continue;
          try { JSON.parse(fs.readFileSync(p, 'utf8')); fs.copyFileSync(p, creds);
            console.warn(`[SESSION-SYS] creds restored +${phone} from ${bak}`); break; } catch {}
        }
        continue;
      }
      // rotate bak1 -> bak2, current -> bak1 (atomic-ish via tmp)
      const bak1 = path.join(dir, 'creds.json.bak1'), bak2 = path.join(dir, 'creds.json.bak2');
      if (fs.existsSync(bak1)) fs.copyFileSync(bak1, bak2);
      fs.copyFileSync(creds, bak1 + '.tmp'); fs.renameSync(bak1 + '.tmp', bak1);
    }
  } catch (e) { console.warn('[SESSION-SYS] vault', e.message); }
}

function saveMetrics() {
  try {
    const out = {};
    for (const [phone, r] of sessions) out[phone] = { drops: r.drops, uptimeMs: r.uptimeMs, repairs: r.repairs.length };
    fs.writeFileSync(metricsPath(), JSON.stringify(out, null, 2));
  } catch {}
}

async function repair(r, s) {
  const hourAgo = Date.now() - 3600000;
  r.repairs = r.repairs.filter(t => t > hourAgo);
  if (r.repairs.length >= MAX_REPAIRS_PER_HOUR) {
    if (!r.alerted) { r.alerted = true;
      notifyStatus(null, `🚨 Session +${r.phone} (${s.name || ''}) keeps failing — circuit breaker open, needs manual check/re-pair.`).catch(() => {}); }
    return;
  }
  r.repairs.push(Date.now());
  console.warn(`[SESSION-SYS] repair #${r.repairs.length} +${r.phone} (${s.status} ${Math.round((Date.now()-r.since)/1000)}s)`);
  await respawnSession(r.phone, 'supervisor repair').catch(() => {});
  transition(r, 'repairing');
}

async function supervise() {
  const live = listSessions();
  const seen = new Set();
  for (const s of live) {
    seen.add(s.phone);
    const r = record(s.phone);
    transition(r, s.status);
    const downFor = Date.now() - r.since;
    if (s.status === 'reconnecting' && downFor > STUCK_MS) await repair(r, s);
    if (s.status !== 'online' && downFor > DOWN_ALERT_MS && !r.alerted) {
      r.alerted = true;
      notifyStatus(null, `⚠️ Session +${s.phone} (${s.name || 'unknown'}) down ${Math.round(downFor/60000)}min — auto-repair running.`).catch(() => {});
    }
  }
  for (const [phone, r] of sessions) {
    if (seen.has(phone) || r.state === 'gone') continue;
    transition(r, 'gone');
    notifyStatus(null, `🚨 Session +${phone} gone — logged out or banned. Re-pair needed.`).catch(() => {});
  }
  if (Date.now() - backupAt > 1800000) { backupAt = Date.now(); vaultCreds(); saveMetrics(); }
}

export function startSessionSystem() {
  if (timer) return;
  vaultCreds();
  timer = setInterval(() => supervise().catch(e => console.warn('[SESSION-SYS]', e.message)), TICK_MS);
  timer.unref?.();
  console.log('[SESSION-SYS] v2 supervisor running');
}

export function getSessionSystemReport() {
  return listSessions().map(s => {
    const r = record(s.phone);
    return { ...s, health: health(r, s), drops: r.drops,
      uptimeMs: r.uptimeMs + (r.state === 'online' ? Date.now() - r.since : 0),
      repairsLastHour: r.repairs.filter(t => t > Date.now() - 3600000).length,
      history: r.history.slice(-10) };
  });
}
