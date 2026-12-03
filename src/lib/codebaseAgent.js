import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getRecentRuntimeLogs, getRuntimeSnapshot } from './runtimeDiagnostics.js';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(process.env.NEXORA_CODEBASE_ROOT || process.cwd());
const MAX_OUTPUT = 12000;
const MAX_FILE = 18000;
const MAX_RESULTS = 80;

const TASKS = new Map([
  ['test', ['npm', ['test']]],
  ['tests', ['npm', ['test']]],
  ['verify', ['npm', ['run', 'verify']]],
  ['lint', ['npm', ['run', 'lint']]],
  ['build', ['npm', ['run', 'build']]],
  ['status', ['git', ['status', '--short']]],
  ['diff', ['git', ['diff', '--stat']]],
  ['log', ['git', ['log', '-8', '--oneline']]],
]);

function clip(value, limit = MAX_OUTPUT) {
  const text = String(value || '');
  return text.length > limit ? `${text.slice(0, limit)}\n…[output clipped]` : text;
}

function safePath(input) {
  const requested = String(input || '').trim().replace(/^['"]|['"]$/g, '');
  if (!requested || requested.includes('\0')) throw new Error('Provide a repository-relative path.');
  const resolved = path.resolve(ROOT, requested);
  if (resolved !== ROOT && !resolved.startsWith(`${ROOT}${path.sep}`)) {
    throw new Error('That path is outside the Nexora repository.');
  }
  return resolved;
}

function relative(file) {
  return path.relative(ROOT, file) || '.';
}

function rejectSensitive(target) {
  const text = String(target || '').toLowerCase();
  if (/(^|[\\/])\.env(?:\.|$)|session|credentials?|secret|token|private[_-]?key|api[_-]?key/.test(text)) {
    throw new Error('Credential, session, and secret files are not available through .ai.');
  }
}

function parseCommand(command) {
  const text = String(command || '').trim();
  if (!text || text.length > 180) throw new Error('Provide one short approved development command.');
  if (/[;&|`$<>\\\n\r]/.test(text) || /\b(?:sudo|curl|wget|ssh|scp|nc|rm|rmdir|del|format|shutdown|reboot|docker|fly|git\s+(?:reset|clean|push|commit|checkout|switch|restore))\b/i.test(text)) {
    throw new Error('That command is blocked. .ai only runs non-destructive local development commands.');
  }
  const parts = text.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)?.map((part) => part.replace(/^['"]|['"]$/g, '')) || [];
  const [program, ...args] = parts;
  const allowed = (
    program === 'npm' && ((args.length === 1 && ['test', 'run'].includes(args[0])) || (args[0] === 'run' && ['test', 'verify', 'lint', 'build'].includes(args[1])))
  ) || (
    program === 'git' && args[0] === 'status' && args.slice(1).every((arg) => ['--short', '--branch'].includes(arg))
  ) || (
    program === 'git' && args[0] === 'diff' && args.slice(1).every((arg) => ['--stat', '--name-only'].includes(arg))
  ) || (
    program === 'git' && args[0] === 'log' && args.every((arg) => /^-?[0-9]+$/.test(arg) || /^--?oneline$/.test(arg) || /^--?decorate$/.test(arg))
  ) || (
    program === 'node' && args[0] === '--check' && args[1] && !args[1].startsWith('-')
  );
  if (!allowed) throw new Error('Approved commands are npm test/verify/lint/build, git status/diff/log, and node --check <file>.');
  if (program === 'node') rejectSensitive(args[1]);
  return [program, args];
}

async function run(program, args) {
  const { stdout, stderr } = await execFileAsync(program, args, {
    cwd: ROOT,
    timeout: 90000,
    maxBuffer: 2 * 1024 * 1024,
    env: {
      PATH: process.env.PATH,
      NODE_ENV: process.env.NODE_ENV || 'test',
      CI: '1',
    },
  });
  return clip([stdout, stderr].filter(Boolean).join('\n')) || '(command completed with no output)';
}

async function readFile(file) {
  rejectSensitive(file);
  const target = safePath(file);
  const stat = await fs.stat(target);
  if (!stat.isFile()) throw new Error('That path is not a file.');
  return clip(await fs.readFile(target, 'utf8'), MAX_FILE);
}

async function search(pattern) {
  const needle = String(pattern || '').trim();
  if (!needle || needle.length > 160) throw new Error('Provide a short search pattern.');
  if (/[\0\n\r]/.test(needle)) throw new Error('Invalid search pattern.');
  const { stdout } = await execFileAsync('git', ['grep', '-n', '-I', '-F', '--', needle], {
    cwd: ROOT,
    timeout: 30000,
    maxBuffer: 2 * 1024 * 1024,
  }).catch((error) => {
    if (error.code === 1) return { stdout: '(no matches)' };
    throw error;
  });
  return clip(stdout, MAX_OUTPUT);
}

function extractQuoted(text) {
  const quoted = String(text || '').match(/["']([^"']+)["']/);
  return quoted?.[1] || String(text || '').replace(/^\s*(?:in|file|path)\s+/i, '').trim();
}

export function isCodebaseRequest(prompt) {
  const text = String(prompt || '').toLowerCase();
  return /\b(?:codebase|code base|repository|repo|source code|project files|runtime|bot status|process status|memory usage|uptime|logs?|recent errors?|run (?:the )?(?:tests?|lint|build|verify)|npm (?:test|run)|git (?:status|diff|log)|read (?:the )?(?:file|source)|inspect (?:the )?(?:file|code)|search (?:the )?(?:code|repo|repository))\b/.test(text);
}

export async function runCodebaseRequest(prompt, { client } = {}) {
  const text = String(prompt || '').trim();
  const lower = text.toLowerCase();

  if (/\b(?:runtime|bot status|process status|memory usage|uptime|health)\b/.test(lower)) {
    return { kind: 'runtime', label: 'live bot runtime', output: JSON.stringify(getRuntimeSnapshot(client), null, 2) };
  }

  if (/\b(?:logs?|recent errors?|error log|console output)\b/.test(lower)) {
    const count = text.match(/\b(\d{1,3})\s+logs?\b/i)?.[1] || 40;
    return { kind: 'logs', label: `last ${count} captured runtime logs`, output: getRecentRuntimeLogs(count).map((entry) => `${entry.at} [${entry.level}] ${entry.text}`).join('\n') || '(no runtime logs captured yet)' };
  }

  if (/\b(?:run|execute)\b/.test(lower)) {
    let task = [...TASKS.keys()].find((name) => new RegExp(`\\b${name}\\b`, 'i').test(lower));
    if (!task) {
      const commandMatch = text.match(/(?:run|execute)\s+(?:command|task)?\s*[:：]?\s*(npm\s+(?:test|run\s+(?:verify|lint|build|test))|git\s+(?:status|diff|log)|node\s+--check\s+\S+)/i);
      if (commandMatch) {
        const [program, args] = parseCommand(commandMatch[1]);
        return { kind: 'command', label: commandMatch[1], output: await run(program, args) };
      }
    }
    if (task) {
      const [program, args] = TASKS.get(task);
      return { kind: 'task', label: `${program} ${args.join(' ')}`, output: await run(program, args) };
    }
  }

  const searchMatch = text.match(/\b(?:search|grep|find)\b(?:\s+the)?(?:\s+(?:code|repo|repository|codebase))?\s+(?:for\s+)?["']?(.+?)["']?\s*$/i);
  if (searchMatch) {
    return { kind: 'search', label: searchMatch[1], output: await search(searchMatch[1]) };
  }

  const fileMatch = text.match(/\b(?:read|show|inspect|open|cat)\b\s+(?:the\s+)?(?:file\s+)?(.+?)(?:\s+in\s+the\s+(?:repo|repository|codebase))?$/i);
  if (fileMatch && /[./\\]/.test(fileMatch[1])) {
    const file = extractQuoted(fileMatch[1]);
    return { kind: 'file', label: relative(safePath(file)), output: await readFile(file) };
  }

  throw new Error('I can inspect files, search the repository, or run approved tasks. Try “.ai run tests”, “.ai git status”, “.ai search the repo for <text>”, or “.ai read src/plugins/ai/ai.js”.');
}

export function codebaseRoot() {
  return ROOT;
}
