import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Edit text here
const TEXT = {
  description: "Save plugin code from a replied message. Usage: .sfp2 <category/name.js>. Owner only.",
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS_DIR = path.resolve(__dirname, '..');

const MAX_SOURCE = 512 * 1024;

/** Normalises the replied text: strips fences WhatsApp leaves behind. */
function extractSource(quoted) {
  const raw =
    quoted?.text ||
    quoted?.message?.conversation ||
    quoted?.message?.extendedTextMessage?.text ||
    quoted?.message?.documentWithCaptionMessage?.message?.documentMessage?.caption ||
    '';
  return String(raw)
    .replace(/^\s*```[a-z]*\s*\n?/i, '')
    .replace(/\n?```\s*$/i, '')
    .trim();
}

/** Resolves a relative target inside src/plugins, or null when it escapes. */
function resolveTarget(relPath) {
  if (!relPath) return null;
  if (relPath.includes('..')) return null;
  const clean = relPath.replace(/^[./\\]+/, '');
  const withExt = clean.endsWith('.js') ? clean : `${clean}.js`;
  const abs = path.resolve(PLUGINS_DIR, withExt);
  if (!abs.startsWith(PLUGINS_DIR + path.sep)) return null;
  return abs;
}

/** True when the source parses as an ES module (via node --check). */
function validatePluginSource(source, name = 'plugin') {
  if (!source || source.length < 20) return { ok: false, reason: 'no code to save' };
  if (source.length > MAX_SOURCE) return { ok: false, reason: 'source is over 512 KB' };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexora-sfp2-'));
  const tmp = path.join(dir, `${name.replace(/[^\w.-]/g, '_')}.mjs`);
  try {
    fs.writeFileSync(tmp, source);
    const check = spawnSync(process.execPath, ['--check', tmp], { encoding: 'utf8' });
    if (check.status !== 0) {
      const detail = (check.stderr || '').split('\n').filter(Boolean).slice(0, 4).join('\n');
      return { ok: false, reason: detail || 'syntax error' };
    }
    return { ok: true };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export default {
  name: 'sfp2',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const targetArg = (args[0] || '').trim();

    if (!targetArg) {
      return await m.reply(
        `Usage: ${p}sfp2 <category/name.js>\n` +
        `Reply to the message holding the code.\n\n` +
        `Example: ${p}sfp2 utility/mycmd.js`
      );
    }

    const target = resolveTarget(targetArg);
    if (!target) {
      return await m.reply.error('That path escapes src/plugins. Give a relative path like utility/mycmd.js.');
    }

    if (!m.quoted?.text && !m.quoted?.message) {
      return await m.reply.error('Reply to the message that holds the code.');
    }
    const code = extractSource(m.quoted);
    if (!code) return await m.reply.error('Reply to the message that holds the code.');

    const verdict = validatePluginSource(code, path.basename(target));
    if (!verdict.ok) {
      return await m.reply.error(`❌ Syntax Error\n\n${verdict.reason}`);
    }

    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, code.endsWith('\n') ? code : `${code}\n`);

    const rel = path.relative(PLUGINS_DIR, target);
    const lines = code.split('\n').length;
    const pluginName = path.basename(target, '.js');
    return await m.reply(
      `✅ Saved ${rel} (${lines} lines, ${(code.length / 1024).toFixed(1)} KB).\n\n` +
      `Apply it with ${p}reload ${pluginName}\n` +
      `It will be lost on the next deploy unless it is committed.`
    );
  },
};
