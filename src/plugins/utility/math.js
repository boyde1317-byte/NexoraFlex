import capabilities from '../../core/capabilities.js';
import { baileysBridge } from '../../core/baileysBridge.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: '📐 Renders LaTeX as a native math card. Usage: .latex <latex expression>',
  usage: 'Usage: `{prefix}math <latex>`\n\nExample: `{prefix}math x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}`\nQuadratic formula, integrals, matrices — anything LaTeX can typeset.',
  message: '{botName} MATH',
  tooBig: 'Expression too long (max {max} characters).',
  message2: '📐 {botName} Math',
  footer: '{botName} • Rich LaTeX V2',
};

export default {
  name: 'latex', // '.math' reserved for the AI step-by-step solver
  aliases: ['tex'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 5000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const latex = args.join(' ').trim();

    if (!latex) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        fill(TEXT.message, { botName: brand.name })
      );
    }
    if (latex.length > 400) {
      return await m.reply.warn(fill(TEXT.tooBig, { max: 400 }));
    }

    if (capabilities.richResponse) {
      try {
        await baileysBridge.sendRichLatex(sock, m.from, {
          latex,
          headerText: fill(TEXT.message2, { botName: brand.name }),
          footer: fill(TEXT.footer, { botName: brand.name }),
        }, { quoted: m });
        return;
      } catch (err) {
        console.warn('[math] rich latex card failed, text fallback:', err.message);
      }
    }

    // Fallback: monospace text
    await m.reply(`\`\`\`${latex}\`\`\``);
  },
};
