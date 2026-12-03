const MAX_ENTRIES = 200;
const entries = [];
const startedAt = Date.now();
let installed = false;

function stringify(value) {
  if (typeof value === 'string') return value;
  try { return JSON.stringify(value); } catch { return String(value); }
}

export function recordRuntimeLog(level, values) {
  entries.push({
    at: new Date().toISOString(),
    level,
    text: values.map(stringify).join(' ').slice(0, 2000),
  });
  if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
}

export function installRuntimeLogCapture() {
  if (installed) return;
  installed = true;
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
  return entries.slice(-count);
}

export function getRuntimeSnapshot(client) {
  const memory = process.memoryUsage();
  const commandStats = typeof client?.getPluginStats === 'function' ? client.getPluginStats() : {};
  return {
    pid: process.pid,
    node: process.version,
    platform: `${process.platform}/${process.arch}`,
    uptimeSeconds: Math.round(process.uptime()),
    processStartedAt: new Date(startedAt).toISOString(),
    memoryMb: Object.fromEntries(Object.entries(memory).map(([key, value]) => [key, Math.round(value / 1024 / 1024 * 10) / 10])),
    loadedCommands: client?.commands?.size ?? null,
    loadedAliases: client?.aliases?.size ?? null,
    pluginStats: commandStats,
    capturedLogEntries: entries.length,
  };
}

installRuntimeLogCapture();
