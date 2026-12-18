import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Top 50 most-used commands by hit count.',
  empty: 'No command usage recorded yet. Run a few commands and try again.',
  row: '*{rank}.* *{name}*\n - *Hits* : {total}\n - *About* : {about}',
  report: '*{botName} — COMMAND DASHBOARD*\n\n*Total command runs:* {totalHits}\n*Commands tracked:* {tracked}\n\n{rows}',
};

export default {
  name: 'dashboard2',
  aliases: ['dash2'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, db, client }) => {
    const used = db?.data?.stats?.commandsUsed || {};
    const entries = Object.entries(used)
      .map(([name, total]) => ({ name, total: Number(total) || 0 }))
      .filter((e) => e.total > 0)
      .sort((a, b) => b.total - a.total);

    if (!entries.length) {
      return m.reply(TEXT.empty);
    }

    const totalHits = entries.reduce((sum, e) => sum + e.total, 0);
    const lines = entries.slice(0, 50).map(({ name, total }, i) => {
      const plugin = client?.commands?.get(name);
      const label = plugin?.description
        ? String(plugin.description).split('\n')[0].slice(0, 60)
        : name;
      return fill(TEXT.row, { rank: i + 1, name, total, about: label });
    });

    await m.reply(fill(TEXT.report, {
      botName: brand.name, totalHits, tracked: entries.length, rows: lines.join('\n\n'),
    }));
  },
};
