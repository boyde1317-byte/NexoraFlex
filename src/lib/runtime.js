// runtime.js — merged from runtimeDiagnostics, runtimeAgent, topCommands, heatmap.

// --- runtimeDiagnostics: captured console logs + process snapshot ---
// installRuntimeLogCapture() runs at import (server.js side-effect-imports
// this module for it), exactly as runtimeDiagnostics.js did.

const RUNTIME_LOG_MAX_ENTRIES = 200;
const runtimeLogEntries = [];
const runtimeStartedAt = Date.now();
let runtimeLogCaptureInstalled = false;

function stringifyLogValue(value) {
  if (typeof value === 'string') return value;
  try { return JSON.stringify(value); } catch { return String(value); }
}

export function recordRuntimeLog(level, values) {
  runtimeLogEntries.push({
    at: new Date().toISOString(),
    level,
    text: values.map(stringifyLogValue).join(' ').slice(0, 2000),
  });
  if (runtimeLogEntries.length > RUNTIME_LOG_MAX_ENTRIES) {
    runtimeLogEntries.splice(0, runtimeLogEntries.length - RUNTIME_LOG_MAX_ENTRIES);
  }
}

export function installRuntimeLogCapture() {
  if (runtimeLogCaptureInstalled) return;
  runtimeLogCaptureInstalled = true;
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    const original = console[level].bind(console);
    console[level] = (...values) => {
      recordRuntimeLog(level, values);
      original(...values);
    };
  }
}

export function getRecentRuntimeLogs(limit = 40) {
  const count = Math.max(1, Math.min(100, Number.parseInt(limit, 10) || 40));
  return runtimeLogEntries.slice(-count);
}

export function getRuntimeSnapshot(client) {
  const memory = process.memoryUsage();
  const commandStats = typeof client?.getPluginStats === 'function' ? client.getPluginStats() : {};
  return {
    pid: process.pid,
    node: process.version,
    platform: `${process.platform}/${process.arch}`,
    uptimeSeconds: Math.round(process.uptime()),
    processStartedAt: new Date(runtimeStartedAt).toISOString(),
    memoryMb: Object.fromEntries(Object.entries(memory).map(([key, value]) => [key, Math.round(value / 1024 / 1024 * 10) / 10])),
    loadedCommands: client?.commands?.size ?? null,
    loadedAliases: client?.aliases?.size ?? null,
    pluginStats: commandStats,
    capturedLogEntries: runtimeLogEntries.length,
  };
}

installRuntimeLogCapture();

// --- runtimeAgent: detect/answer runtime questions for the AI plugin ---

export function isRuntimeRequest(prompt) {
  const text = String(prompt || '').toLowerCase();
  return /\b(?:runtime|bot status|process status|memory usage|memory|uptime|health|connection status|loaded plugins?|plugin stats?|command stats?|recent (?:errors?|logs?)|error log|runtime logs?|console output)\b/.test(text);
}

export function inspectRuntime(prompt, { client } = {}) {
  const text = String(prompt || '').toLowerCase();
  if (/\b(?:logs?|recent errors?|error log|console output)\b/.test(text)) {
    const count = text.match(/\b(\d{1,3})\s+logs?\b/i)?.[1] || 40;
    const output = getRecentRuntimeLogs(count)
      .map((entry) => `${entry.at} [${entry.level}] ${entry.text}`)
      .join('\n') || '(no runtime logs captured yet)';
    return { kind: 'logs', label: `last ${count} captured runtime logs`, output };
  }

  return {
    kind: 'runtime',
    label: 'read-only live bot runtime snapshot',
    output: JSON.stringify(getRuntimeSnapshot(client), null, 2),
  };
}

// --- topCommands: most-run commands from recorded usage ---
// Dead names, category-less internals, and owner/hidden buckets are dropped;
// ties break by name so ranking is deterministic.

export const TOP_COMMANDS = 5;

export const rankTopCommands = (commandsUsed = {}, commands, limit = TOP_COMMANDS) => {
  if (!commands || typeof commands.get !== 'function') return [];

  return Object.entries(commandsUsed || {})
    .map(([name, uses]) => ({ name, uses: Number(uses) || 0, cmd: commands.get(name) }))
    .filter(({ cmd }) => {
      const cat = (cmd?.category || '').toLowerCase();
      return Boolean(cat) && cat !== 'owner' && cat !== 'hidden';
    })
    .filter(({ uses }) => uses > 0)
    .sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map(({ name, uses, cmd }) => ({ name, uses, category: (cmd.category || '').toLowerCase() }));
};

// --- heatmap: in-memory group activity (behind .heatchart) ---
// 24 hourly + 7 weekday buckets + per-user counter per group. Hourly buckets
// rotate lazily on the first message of a new day; users capped per group.

const HEAT_MAX_USERS_PER_GROUP = 200;
const heatStore = new Map(); // jid -> { dayKey, hours, days, users, total }

function heatDayKeyOf(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function trackActivity(jid, sender, ts = Date.now()) {
  if (!jid || jid.endsWith('@broadcast') || jid.endsWith('@newsletter')) return;
  try {
    const d = new Date(ts);
    const todayKey = heatDayKeyOf(ts);

    let rec = heatStore.get(jid);
    if (!rec) {
      if (heatStore.size >= 200) heatStore.delete(heatStore.keys().next().value);
      rec = { dayKey: todayKey, hours: new Uint32Array(24), days: new Uint32Array(7), users: new Map(), total: 0 };
      heatStore.set(jid, rec);
    }
    if (rec.dayKey !== todayKey) {
      rec.hours.fill(0);
      rec.dayKey = todayKey;
    }

    rec.hours[d.getHours()]++;
    rec.days[d.getDay()]++;
    rec.total++;

    if (sender) {
      rec.users.set(sender, (rec.users.get(sender) || 0) + 1);
      if (rec.users.size > HEAT_MAX_USERS_PER_GROUP) {
        let quiet = null, min = Infinity;
        for (const [u, n] of rec.users) { if (n < min) { min = n; quiet = u; } }
        if (quiet) rec.users.delete(quiet);
      }
    }
  } catch (_) { /* never break message handling for a tally */ }
}

export function getHeat(jid) {
  const rec = heatStore.get(jid);
  if (!rec) return null;
  const top = [...rec.users.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([phone, count]) => ({ phone, count }));
  return {
    hours: Array.from(rec.hours),
    days: Array.from(rec.days),
    total: rec.total,
    top,
    activeUsers: rec.users.size,
  };
}
