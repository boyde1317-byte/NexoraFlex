import { buildCategoryIndex } from '../../lib/commandDirectory.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Show the total number of the bot features (commands).',
  report: '*{botName} — FEATURES*\n\n*Total bot features right now: {total}*\n*Categories: {categories}*\n\n{breakdown}',
  noCommands: 'No commands loaded.',
};

export default {
  name: 'totalfeatures',
  aliases: [],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, client }) => {
    const total = client?.commands?.size || 0;
    const byCat = buildCategoryIndex();
    const breakdown = [...byCat.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([cat, cmds]) => `• ${cat}: ${cmds.length}`)
      .join('\n');

    await m.reply(fill(TEXT.report, {
      botName: brand.name, total, categories: byCat.size,
      breakdown: breakdown || TEXT.noCommands,
    }));
  },
};
