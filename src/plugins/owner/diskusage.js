import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

// Edit text here
const TEXT = {
  description: 'Show biggest folders in /app/data (owner only).',
  header: '💾 *Disk usage — /app/data*',
  failed: '⨯ Could not read disk usage: {error}',
};

export default {
  name: 'diskusage',
  aliases: ['du', 'disk'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 10000,
  execute: async ({ m }) => {
    try {
      const { stdout } = await run('du', ['-h', '-d', '2', '-a', '/app/data'], { timeout: 60000 });
      const rows = stdout.trim().split('\n')
        .map(l => { const [size, path] = l.split('\t'); return { size, path }; })
        .filter(r => r.path !== '/app/data');
      const toMB = s => { const n = parseFloat(s); return s.endsWith('G') ? n * 1024 : s.endsWith('K') ? n / 1024 : n; };
      rows.sort((a, b) => toMB(b.size) - toMB(a.size));
      const total = stdout.trim().split('\n').find(l => l.endsWith('\t/app/data'))?.split('\t')[0];
      const lines = rows.slice(0, 15).map(r => `${r.size.padStart(6)}  ${r.path.replace('/app/data/', '')}`);
      await m.reply(`${TEXT.header}\nTotal: ${total || '?'}\n\n\`\`\`\n${lines.join('\n')}\n\`\`\``);
    } catch (e) {
      await m.reply(TEXT.failed.replace('{error}', e.message));
    }
  },
};
