import cp, { exec as _exec } from 'child_process';
import { promisify } from 'util';

// Edit text here
const TEXT = {
  description: "Run a shell command on the host (owner only). Usage: .shell <command>",
};

const exec = promisify(_exec).bind(cp);
const MAX_OUT = 4000;

const trim = (s) => {
  const t = String(s || '').trim();
  return t.length > MAX_OUT ? `${t.slice(0, MAX_OUT)}\n…(truncated)` : t;
};

export default {
  name: 'shell',
  aliases: ['$'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, args }) => {
    const cmd = args.join(' ').trim();
    if (!cmd) return await m.reply.error('Usage: `.shell <command>`');
    await m.reply('Executing...');
    try {
      const { stdout, stderr } = await exec(cmd, { timeout: 30000, maxBuffer: 2 * 1024 * 1024 });
      if (stdout.trim()) await m.reply(trim(stdout));
      if (stderr.trim()) await m.reply(`stderr:\n${trim(stderr)}`);
      if (!stdout.trim() && !stderr.trim()) await m.reply('(no output)');
    } catch (e) {
      const out = trim(e.stdout || '');
      const err = trim(e.stderr || e.message || '');
      if (out) await m.reply(out);
      if (err) await m.reply(`Error:\n${err}`);
      if (!out && !err) await m.reply('Command failed with no output.');
    }
  },
};
