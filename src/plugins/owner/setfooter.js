import { footerManager } from '../../core/footer.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Changes the global active bot message footer style (Owner Only).",
  usagePrefixSetfooterClean: "⚠️ *Usage:* `{prefix}setfooter <clean|minimal|professional>`\n\n_Current footer style:_ *{active}*\n\n*Examples:*\n• *clean:* NEXORA MD • By Aizen\n• *minimal:* Nexora\n• *professional:* © Nexora MD Framework",
  invalidStyleArgsAvailable: "Invalid style: *\"{args}\"*.\nAvailable options: `clean`, `minimal`, `professional`.",
  botMessageFooterStyle: `✅ *BOT MESSAGE FOOTER STYLE UPDATED!*

• *Active Style:* _{input}_
• *Preview:* _{sample}_`,
};

export default {
  name: 'setfooter',
  aliases: ['footerstyle', 'footer'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const active = footerManager.getStyle();

    if (!args[0]) {
      return await m.reply(fill(TEXT.usagePrefixSetfooterClean, { prefix: p, active: active.toUpperCase() }));
    }

    const input = args[0].toLowerCase();
    if (!['clean', 'minimal', 'professional'].includes(input)) {
      return await m.reply.error(fill(TEXT.invalidStyleArgsAvailable, { args: args[0] }));
    }

    footerManager.setStyle(input);
    const sample = footerManager.getFooter(input);

    await m.reply(fill(TEXT.botMessageFooterStyle, { input: input.toUpperCase(), sample: sample }));
  }
};
