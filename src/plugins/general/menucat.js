import { mixedCard } from '../../lib/interactiveKit.js';
import { ALPHA_HEADER_JPEG } from '../../menu/alphaHeader.js';
import { buildCategoryIndex, matchCategory, categoryEmoji } from '../../lib/commandDirectory.js';
import { toSmallcaps } from '../../lib/text.js';

// Edit text here
const TEXT = {
  description: 'Open one command category as its own interactive menu.',
  picker: '⚡ Commands',
  backCategories: '⬅️ Back to categories',
  backMain: '🏠 Back to main menu',
  footer: 'Λ NEXORA',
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
      '╔══════════════════╗',
      `   ${categoryEmoji(cat)} *${toSmallcaps(cat.toUpperCase())}*`,
      '╚══════════════════╝',
      '',
      '╭┈┈⬡「 📊 *ɪɴꜰᴏ* 」',
      `┃ ◦ Total: *${cmds.length}* commands`,
      '╰┈┈⬡',
      '',
      `╭┈┈⬡「 ${categoryEmoji(cat)} *${toSmallcaps(cat)}* 」`,
      ...cmds.map((c, i) => `┃ ${i + 1}. ${p}${c.name}`),
      '╰┈┈⬡',
      '',
      '*━━━━━━━━━━━━━━━*',
    ].join('\n');
    await mixedCard(sock, m.from, { text, footer: TEXT.footer, image: ALPHA_HEADER_JPEG, title: 'NEXORA' }, [
      { kind: 'action', label: TEXT.backMain, cmd: `${p}menu` },
    ], { quoted: m });
  },
};
