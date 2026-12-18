/**
 * logo.js — Main command of the logomaker category.
 *
 */
import { STYLES, sendLogo } from '../../lib/logoMaker.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "AI logo maker. Usage: .logo <text> [style] — .logo styles to list styles",
  titleLogoMaker: "🎨 LOGO MAKER",
  footerPrefixLogoTextStyle: "{prefix}logo <text> [style]  •  e.g. {prefix}logo NEXORA neon",
  headerStyle: "Style",
  headerLooksLike: "Looks like",
};

export default {
  name: 'logo',
  aliases: ['logomaker', 'makelogo'],
  category: 'logomaker',
  description: TEXT.description,
  cooldown: 15000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';

    if (!args.length || args[0]?.toLowerCase() === 'styles') {
      return await richTableCard(sock, m.from, {
        title: TEXT.titleLogoMaker,
        headers: [TEXT.headerStyle, TEXT.headerLooksLike],
        rows: Object.entries(STYLES).map(([id, s]) => [`${s.emoji} ${s.label}`, s.hint]),
        footer: fill(TEXT.footerPrefixLogoTextStyle, { prefix: (p) }),
      }, { quoted: m });
    }

    const words = args.slice();
    let styleId = 'minimalist';
    const last = words[words.length - 1]?.toLowerCase();
    if (last && STYLES[last] && words.length > 1) {
      styleId = last;
      words.pop();
    } else if (args[0]?.toLowerCase() === 'style' && STYLES[args[1]?.toLowerCase()]) {
      styleId = args[1].toLowerCase();
      words.shift(); words.shift();
    }

    await sendLogo({ m, sock, styleId, text: words.join(' '), prefix: p });
  },
};
