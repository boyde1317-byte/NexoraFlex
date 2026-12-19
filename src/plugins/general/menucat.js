import { mixedCard } from '../../lib/interactiveKit.js';
import { ALPHA_HEADER_JPEG } from '../../menu/alphaHeader.js';
import { buildCategoryIndex, matchCategory, categoryEmoji, titleize } from '../../lib/commandDirectory.js';

// Edit text here
const TEXT = {
  description: 'Open one command category as its own interactive menu.',
  picker: '⚡ Commands',
  backCategories: '⬅️ Back to categories',
  backMain: '🏠 Back to main menu',
  footer: 'Λ NEXORA ALPHA',
  unknown: 'Unknown category. Open the main menu and pick one.',
};

export default {
  name: 'menucat',
  aliases: ['category'],
  category: 'general',
  description: TEXT.description,
  cooldown: 1000,

  execute: async ({ sock, m, args = [], prefix }) => {
    const p = prefix || '.';
    const byCat = buildCategoryIndex();
    const cat = matchCategory((args[0] || '').toLowerCase(), byCat);
    if (!cat) return m.reply(TEXT.unknown);
    const cmds = byCat.get(cat);
    const text = [
      `${categoryEmoji(cat)} *${titleize(cat).toUpperCase()}* — ${cmds.length} commands`,
      '',
      ...cmds.map(c => `▸ \`${p}${c.name}\`${c.description ? ` — ${c.description}` : ''}`),
    ].join('\n');
    await mixedCard(sock, m.from, { text, footer: TEXT.footer, image: ALPHA_HEADER_JPEG, title: 'NEXORA ALPHA' }, [
      { kind: 'action', label: TEXT.backMain, cmd: `${p}menu` },
    ], { quoted: m });
  },
};
