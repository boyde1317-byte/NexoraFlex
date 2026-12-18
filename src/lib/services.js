import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { unzipSync, gunzipSync } from 'fflate';
import { config } from '../../config/index.js';
import { db } from '../database/db.js';
import { client } from '../core/client.js';
import { mixedCard } from './interactiveKit.js';
import { withChannelPill } from './brand.js';

// --- Backup (backupService.js) ---

const BACKUP_DIR = path.resolve(process.cwd(), process.env.BACKUP_DIR || 'backups');
const INTERVAL_MS = 24 * 60 * 60 * 1000; // backup at most every 24h
const CHECK_MS = 60 * 60 * 1000;       // check hourly
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // keep 7 days

let _timer = null;

export function listBackups() {
  try {
    if (!fs.existsSync(BACKUP_DIR)) return [];
    return fs.readdirSync(BACKUP_DIR)
      .filter(f => /^db-\d{8}-\d{6}\.json$/.test(f))
      .map(f => {
        const full = path.join(BACKUP_DIR, f);
        const st = fs.statSync(full);
        return { name: f, path: full, size: st.size, mtime: st.mtimeMs };
      })
      .sort((a, b) => b.mtime - a.mtime);
  } catch (_) {
    return [];
  }
}

export function runBackup(db) {
  try { db?.saveSync?.(); } catch (_) {}
  const dbPath = path.resolve(process.cwd(), config.dbPath);
  if (!fs.existsSync(dbPath)) return { ok: false, error: 'No database file found.' };

  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const now = new Date();
  const stamp = [
    'db',
    `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`,
    `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`,
  ].join('-');
  const target = path.join(BACKUP_DIR, `${stamp}.json`);
  const tmp = `${target}.tmp`;
  fs.copyFileSync(dbPath, tmp);
  fs.renameSync(tmp, target);

  pruneBackups();
  return { ok: true, entry: listBackups().find(b => b.path === target) };
}

export function pruneBackups(nowMs = Date.now()) {
  const cutoff = nowMs - RETENTION_MS;
  let removed = 0;
  for (const b of listBackups()) {
    if (b.mtime < cutoff) {
      try { fs.unlinkSync(b.path); removed++; } catch (_) {}
    }
  }
  return removed;
}

export function restoreBackup(name, db) {
  if (!/^db-\d{8}-\d{6}\.json$/.test(name)) return { ok: false, error: 'Invalid backup filename.' };
  const src = path.join(BACKUP_DIR, name);
  if (!fs.existsSync(src)) return { ok: false, error: 'Backup not found.' };

  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(src, 'utf-8')); }
  catch { return { ok: false, error: 'Backup file is corrupted.' }; }
  if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'Backup file is not a database.' };

  const dbPath = path.resolve(process.cwd(), config.dbPath);
  try {
    if (fs.existsSync(dbPath)) fs.copyFileSync(dbPath, `${dbPath}.pre-restore`);
    fs.copyFileSync(src, dbPath);
    db?.reload?.();
    db?.saveSync?.();
    return { ok: true, restored: name };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export function scheduleBackups(db) {
  if (_timer) clearInterval(_timer);
  const tick = async () => {
    try {
      const latest = listBackups()[0];
      const age = latest ? Date.now() - latest.mtime : Infinity;
      if (age >= INTERVAL_MS) {
        const res = runBackup(db);
        if (res.ok) {
          const { mtime } = fs.statSync(res.entry.path);
          console.log(`[BACKUP] Database snapshot saved: ${res.entry.name} (${Math.round(res.entry.size / 1024)} KB) at ${new Date(mtime).toISOString()}`);
        }
      }
    } catch (err) {
      console.warn('[BACKUP] Scheduled check failed:', err.message);
    }
  };
  tick();
  _timer = setInterval(tick, CHECK_MS);
  _timer.unref?.();
}

export function backupDir() { return BACKUP_DIR; }

// --- Daily digest (digestService.js) ---

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const DELIVER_HOUR       = 8;   // 08:00 server-local time
const FALLBACK_FACTS = [
  'Honey never spoils — 3,000-year-old jars found in Egyptian tombs were still edible.',
  'Octopuses have three hearts, and two of them stop beating when they swim.',
  'Bananas are berries, but strawberries are not.',
  'A day on Venus is longer than a year on Venus.',
  'The first computer bug was an actual moth, taped into a logbook in 1947.',
  'Sharks existed before trees — by about 50 million years.',
  'The Eiffel Tower grows about 15 cm taller in summer due to thermal expansion.',
  'Wombat poop is cube-shaped so it does not roll away.',
];

if (!db.data.digest) db.data.digest = { subscribers: {} };

const todayStr = () => new Date().toISOString().slice(0, 10);

export function getSubscribers() {
  return db.data.digest.subscribers;
}

export async function fetchFact() {
  try {
    const res = await Promise.race([
      fetch('https://uselessfacts.jsph.pl/api/v2/facts/random'),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000)),
    ]);
    if (!res.ok) throw new Error('API ' + res.status);
    const data = await res.json();
    if (data?.text) return data.text;
    throw new Error('empty');
  } catch (_) {
    try {
      const res = await fetch('https://uselessfacts.jsph.pl/api/v2/facts/random');
      if (res.ok) {
        const data = await res.json();
        if (data?.text) return data.text;
      }
    } catch (_) {}
    return FALLBACK_FACTS[Math.floor(Math.random() * FALLBACK_FACTS.length)];
  }
}

async function deliverDigest(jid) {
  const sock = client.socket;
  if (!sock?.sendMessage) return false;
  const fact = await fetchFact();
  const body = `✦ *DAILY DIGEST* ✦\n\n🧠 ${fact}\n\n_To stop these, send_ _.unsubscribe_`;
  try {
    await mixedCard(sock, jid, {
      text: body,
      footer: 'NEXORA • Daily Digest',
    }, [
      { kind: 'action', label: '🔄 Another Fact', cmd: '.fact' },
      { kind: 'action', label: '❌ Unsubscribe',  cmd: '.unsubscribe' },
    ]);
    return true;
  } catch (_) {
    try {
      await sock.sendMessage(jid, { text: body });
      return true;
    } catch (_) {
      return false; // dead chat — keep subscriber, try again tomorrow
    }
  }
}

async function sweep() {
  try {
    const now = new Date();
    if (now.getHours() < DELIVER_HOUR) return;          // not 08:00 yet
    const today = todayStr();
    for (const [jid, sub] of Object.entries(db.data.digest.subscribers)) {
      if (sub.lastSentDate === today) continue;          // already delivered
      const ok = await deliverDigest(jid);
      if (ok) {
        sub.lastSentDate = today;
        try { db.save(); } catch (_) {}
        await new Promise(r => setTimeout(r, 2000));      // gentle between chats
      }
    }
  } catch (err) {
    console.warn('[DIGEST] sweep failed:', err.message || err);
  }
}

export function initDigestService() {
  console.log('[DIGEST] service armed (daily 08:00 local, 5-min checks)');
  setInterval(sweep, CHECK_INTERVAL_MS);
  sweep().catch(() => {}); // boot sweep — late digest on restart after 08:00
}

// --- Reminders (reminderService.js) ---

const MAX_PER_USER = 10;
const MAX_AHEAD_MS = 30 * 24 * 3600 * 1000;   // 30 days
const MISSED_WINDOW_MS = 24 * 3600 * 1000;    // deliver up to 24h late

const _timers = new Map(); // id → Timeout

function load() {
  if (!Array.isArray(db.data.reminders)) db.data.reminders = [];
  return db.data.reminders;
}
const save = () => db.save();

function newId() {
  return 'r' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
}

async function getSocket() {
  const { client } = await import('../core/client.js');
  return client.socket;
}

async function fire(rem) {
  remove(rem.id, rem.jid);
  try {
    const sock = await getSocket();
    if (!sock) throw new Error('no active socket');
    const overdue = Date.now() - rem.triggerAt > 60000;
    const text =
      `⏰ *REMINDER*\n\n❯ ${rem.text}\n\n` +
      (overdue
        ? `_set ${formatDuration(Date.now() - rem.createdAt)} ago — I was offline when it came due, sorry for the delay_`
        : `_set ${formatDuration(Date.now() - rem.createdAt)} ago_`);
    await sock.sendMessage(rem.jid, {
      text,
      mentions: rem.jid.endsWith('@g.us') ? [] : [rem.jid],
      contextInfo: withChannelPill(),
    });
  } catch (err) {
    console.warn('[REMINDER] delivery failed, re-queuing:', err.message);
    load().push(rem);
    save();
  }
}

function arm(rem) {
  if (_timers.has(rem.id)) return;
  const delay = Math.max(rem.triggerAt - Date.now(), 0);
  const t = setTimeout(async () => {
    _timers.delete(rem.id);
    await fire(rem);
  }, delay);
  t.unref?.();
  _timers.set(rem.id, t);
}

export function formatDuration(ms) {
  if (ms < 0) ms = 0;
  const s = Math.round(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600),
        m = Math.floor((s % 3600) / 60), sec = s % 60;
  const parts = [];
  if (d) parts.push(`${d}d`);
  if (h) parts.push(`${h}h`);
  if (m) parts.push(`${m}m`);
  if (!d && !h && sec) parts.push(`${sec}s`);
  return parts.join(' ') || '0s';
}

export function addReminder({ jid, text, triggerAt }) {
  const all = load();
  if (all.filter(r => r.jid === jid).length >= MAX_PER_USER)
    return { error: `You already have ${MAX_PER_USER} active reminders. Cancel one first with \`.remind list\`.` };
  const ahead = triggerAt - Date.now();
  if (ahead <= 0) return { error: 'That time is already in the past.' };
  if (ahead > MAX_AHEAD_MS) return { error: 'Reminders can be at most 30 days ahead.' };
  const rem = { id: newId(), jid, text: text.slice(0, 200), triggerAt, createdAt: Date.now() };
  all.push(rem);
  save();
  arm(rem);
  return { reminder: rem };
}

export function listReminders(jid) {
  return load().filter(r => r.jid === jid).sort((a, b) => a.triggerAt - b.triggerAt);
}

export function remove(id, jid) {
  const all = load();
  const i = all.findIndex(r => r.id === id && (!jid || r.jid === jid));
  if (i === -1) return false;
  const t = _timers.get(id);
  if (t) { clearTimeout(t); _timers.delete(id); }
  all.splice(i, 1);
  save();
  return true;
}

export function clearReminders(jid) {
  const all = load();
  const keep = [];
  let removed = 0;
  for (const r of all) {
    if (r.jid === jid) {
      const t = _timers.get(r.id);
      if (t) { clearTimeout(t); _timers.delete(r.id); }
      removed++;
    } else keep.push(r);
  }
  if (removed) { db.data.reminders = keep; save(); }
  return removed;
}

export function initReminderService() {
  const all = load();
  const now = Date.now();
  const keep = [];
  let armed = 0, missed = 0, dropped = 0;
  for (const r of all) {
    const late = now - r.triggerAt;
    if (late > MISSED_WINDOW_MS) { dropped++; continue; }        // too old — drop
    keep.push(r);
    if (late > 0) {
      missed++;
      r.triggerAt = now + missed * 2000;
    }
    arm(r);
    armed++;
  }
  if (dropped || missed) { db.data.reminders = keep; save(); }
  console.log(`[REMINDER] boot sweep: ${armed} armed, ${missed} late deliveries queued, ${dropped} dropped as stale`);
  return { armed, missed, dropped };
}

// --- Code pull (codePull.js) ---

export const PULL_LIMITS = {
  maxDownloadMB: 25,   // archive fetch cap
  maxExtractedMB: 80,  // total unpacked bytes cap
  maxFiles: 3000,      // file count cap
  cacheTTLms: 10 * 60 * 1000,
  cacheEntries: 4,
};

const UA = 'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120 Mobile';

const PRIVATE_HOST_RE =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|::1|\[::1\]|172\.(1[6-9]|2\d|3[01])\.)/i;

export function normalizeSource(raw) {
  if (!raw) return null;
  let url = raw.trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (PRIVATE_HOST_RE.test(u.hostname)) return null;
  return u;
}

export async function classifySource(u) {
  const href = u.toString();

  if (/mediafire\.com\/file\//i.test(u.hostname + u.pathname)) {
    return { kind: 'mediafire', effectiveUrl: href, name: decodeURIComponent(u.pathname.split('/')[2] || 'mediafire') };
  }

  const gh = u.hostname === 'github.com' && href.match(/^https?:\/\/github\.com\/([\w.-]+)\/([\w.-]+)(\/|$)/i);
  if (gh && !/\/(archive|releases?|raw|blob)\b/i.test(u.pathname)) {
    const [, owner, repo] = gh;
    const zipUrl = `https://github.com/${owner}/${repo}/archive/HEAD.zip`;
    return { kind: 'github-repo', effectiveUrl: zipUrl, name: `${owner}-${repo}` };
  }

  const pathname = u.pathname.toLowerCase();
  if (pathname.endsWith('.zip') || pathname.endsWith('.tar.gz') || pathname.endsWith('.tgz')) {
    return { kind: 'archive', effectiveUrl: href, name: decodeURIComponent(u.pathname.split('/').pop() || 'archive') };
  }

  return { kind: 'file', effectiveUrl: href, name: decodeURIComponent(u.pathname.split('/').pop() || 'file') };
}

async function mediafireDirect(pageUrl) {
  const page = await fetchText(pageUrl);
  let m = page.match(/href="\/\/www\.mediafire\.com\/file\/[^"]*dkey=[^"]*"/);
  let page2 = page;
  if (m) {
    const dkeyUrl = m[0].replace('href="', 'https://').replace(/&amp;/g, '&');
    page2 = await fetchText(dkeyUrl, pageUrl);
  }
  const dm = page2.match(/https?:\/\/download\d+\.mediafire\.com\/[^"'\s\\]+/);
  if (!dm) throw new Error('Could not resolve a direct download link from MediaFire.');
  return dm[0].replace(/&amp;/g, '&');
}

async function fetchText(url, referer) {
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
    headers: { 'User-Agent': UA, ...(referer ? { Referer: referer } : {}) },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${new URL(url).hostname}`);
  return (await res.text()).slice(0, 2_000_000);
}

async function downloadBytes(url, referer, capMB = PULL_LIMITS.maxDownloadMB) {
  const cap = capMB * 1024 * 1024;
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(90000),
    headers: { 'User-Agent': UA, ...(referer ? { Referer: referer } : {}) },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw new Error('Empty download.');
  if (buf.length > cap) throw new Error(`Too big: ${buf.length} bytes (cap ${cap}).`);
  return buf;
}

function untar(buf) {
  const files = new Map();
  let off = 0, longName = null;
  while (off + 512 <= buf.length) {
    const header = buf.subarray(off, off + 512);
    let name = longName || header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    longName = null;
    const sizeStr = header.subarray(124, 136).toString('utf8').replace(/\0.*$/, '').trim();
    const size = parseInt(sizeStr, 8) || 0;
    const type = String.fromCharCode(header[100] || 0x30);
    off += 512;
    const data = buf.subarray(off, off + size);
    off += Math.ceil(size / 512) * 512;
    if (!name || name === './') continue;
    if (type === 'L') { longName = data.toString('utf8').replace(/\0.*$/, ''); continue; }
    if (type === 'x' || type === 'g') continue;         // pax headers
    if (type === '0' || type === '\0') files.set(name, new Uint8Array(data));
  }
  return files;
}

function safeEntry(name) {
  if (!name || name.startsWith('/') || name.includes('..') || name.includes('\\')) return null;
  if (name.endsWith('/')) return null;          // directory marker, not a file
  if (/(^|\/)__MACOSX\//i.test(name) || /(^|\/)\.DS_Store$/i.test(name)) return null;
  return name.replace(/\/+$/, '');
}

function unpack(buf, name) {
  let files;
  if (/\.(tgz|tar\.gz)$/i.test(name)) {
    files = untar(gunzipSync(new Uint8Array(buf)));
  } else {
    files = new Map(Object.entries(unzipSync(new Uint8Array(buf))));
  }
  const out = new Map();
  let total = 0;
  for (const [raw, data] of files) {
    if (out.size >= PULL_LIMITS.maxFiles) break;
    const clean = safeEntry(raw);
    if (!clean) continue;
    total += data.length;
    if (total > PULL_LIMITS.maxExtractedMB * 1024 * 1024) {
      throw new Error('Archive too large after unpacking (over 80MB).');
    }
    out.set(clean, data);
  }
  if (!out.size) throw new Error('No usable files inside the archive.');
  const firstSegs = new Set([...out.keys()].map((k) => k.split('/')[0]));
  if (firstSegs.size === 1) {
    const strip = [...firstSegs][0];
    const stripped = new Map();
    for (const [k, v] of out) stripped.set(k.slice(strip.length + 1) || k, v);
    return stripped;
  }
  return out;
}

const cache = new Map(); // key → { expires, codebase }

const cacheKey = (url) => crypto.createHash('sha1').update(url).digest('hex').slice(0, 12);

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expires) { cache.delete(key); return null; }
  return hit.codebase;
}

function cachePut(key, codebase) {
  cache.set(key, { expires: Date.now() + PULL_LIMITS.cacheTTLms, codebase });
  while (cache.size > PULL_LIMITS.cacheEntries) cache.delete(cache.keys().next().value);
}

export async function pullCode(rawUrl) {
  const u = normalizeSource(rawUrl);
  if (!u) throw new Error('Invalid or blocked URL.');

  const key = cacheKey(u.toString());
  const cached = cacheGet(key);
  if (cached) return { ...cached, fromCache: true };

  const src = await classifySource(u);
  let codebase;

  if (src.kind === 'mediafire') {
    const direct = await mediafireDirect(u.toString());
    const buf = await downloadBytes(direct, u.toString());
    const directName = decodeURIComponent(new URL(direct).pathname.split('/').pop() || '');
    const archiveName = /\.(zip|tar\.gz|tgz)$/i.test(directName) ? directName : `${src.name}.zip`;
    codebase = /\.(zip|tar\.gz|tgz)$/i.test(directName)
      ? { kind: 'archive', name: src.name, archiveName, archiveBuffer: buf, files: unpack(buf, archiveName), }
      : { kind: 'file', name: src.name, buf };
  } else if (src.kind === 'github-repo' || src.kind === 'archive') {
    const buf = await downloadBytes(src.effectiveUrl);
    const archiveName = src.kind === 'github-repo' ? `${src.name}.zip` : src.name;
    codebase = { kind: 'archive', name: src.name, archiveName, archiveBuffer: buf, files: unpack(buf, archiveName) };
  } else {
    const buf = await downloadBytes(src.effectiveUrl, null, 10);
    codebase = { kind: 'file', name: src.name, buf };
  }

  if (codebase.kind === 'archive') {
    codebase.totalBytes = [...codebase.files.values()].reduce((a, v) => a + v.length, 0);
  }
  cachePut(key, codebase);
  return { ...codebase, fromCache: false };
}

export function findInCodebase(files, wanted) {
  const q = wanted.trim().replace(/^\.?\//, '');
  if (files.has(q)) return [q, files.get(q)];
  const lower = q.toLowerCase();
  const candidates = [...files.keys()].filter((k) => k.toLowerCase().includes(lower));
  if (candidates.length === 1) return [candidates[0], files.get(candidates[0])];
  candidates.sort((a, b) => a.length - b.length);
  if (candidates.length > 1) return [candidates[0], files.get(candidates[0]), candidates];
  return null;
}
