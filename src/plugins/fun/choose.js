import { mixedCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Choose between options. Usage: .choose option1, option2, ...",
  usageChooseOptionOption: "Usage: .choose option1, option2, ...\nExample: .choose pizza, burger, pasta",
  titleChoose: "CHOOSE",
  provideAtLeastTwo: "Provide at least two options separated by commas.",
  decisionOptionsOptionsI: "✦ *DECISION* ✦\n\nOptions: {options}\n\nI choose: *{chosen}*\n{commentary}",
  footerNexoraChooser: "NEXORA • Chooser",
  labelDecideAgain: "🔄 Decide Again",
};

export default {
  name: 'choose',
  aliases: ['pick', 'decide'],
  category: 'fun',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ sock, m, args, prefix }) => {
    const input = args.join(' ');
    if (!input) {
      return await m.reply.info(TEXT.usageChooseOptionOption, TEXT.titleChoose);
    }
    const options = input.split(',').map(o => o.trim()).filter(Boolean);
    if (options.length < 2) {
      return await m.reply.error(TEXT.provideAtLeastTwo);
    }
    
    const chosen = options[Math.floor(Math.random() * options.length)];
    
    const commentary = options.length === 2
      ? `Coin flip energy, but more thoughtful. ☕`
      : options.length <= 4
      ? `Narrowed it down. You're welcome. ✦`
      : `So many choices. I've made the call. ⚡`;

    await mixedCard(sock, m.from, {
      text: fill(TEXT.decisionOptionsOptionsI, { options: (options.join(', ')), chosen, commentary }),
      footer: TEXT.footerNexoraChooser
    }, [
      { kind: 'action', label: TEXT.labelDecideAgain, cmd: `${prefix}choose ${input}` }
    ], { quoted: m });
  }
};
