import { getRecentRuntimeLogs, getRuntimeSnapshot } from './runtimeDiagnostics.js';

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
