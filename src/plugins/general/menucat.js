import { mixedCard } from '../../lib/interactiveKit.js';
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
    const sections = [];
    for (let i = 0; i < cmds.length; i += 25) {
      sections.push({
        title: `${categoryEmoji(cat)} ${titleize(cat)} ${i + 1}-${Math.min(i + 25, cmds.length)}`,
        rows: cmds.slice(i, i + 25).map(c => ({
          id: `${p}${c.name}`,
          title: `${p}${c.name}`,
          description: String(c.description || '').slice(0, 60),
        })),
      });
    }
    await mixedCard(sock, m.from, {
      text: `${categoryEmoji(cat)} *${titleize(cat).toUpperCase()}* — ${cmds.length} commands\n\nTap below and pick a command to run it.`,
      footer: TEXT.footer,
    }, [
      { kind: 'custom', name: 'single_select', paramsJson: JSON.stringify({ title: TEXT.picker, sections }) },
      { kind: 'action', label: TEXT.backCategories, cmd: `${p}menu` },
      { kind: 'action', label: TEXT.backMain, cmd: `${p}menu` },
    ], { quoted: m });
  },
};
