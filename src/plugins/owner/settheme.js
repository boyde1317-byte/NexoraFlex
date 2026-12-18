import { themeManager } from '../../ui/themeManager.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Changes the global active bot design theme (Owner Only).",
  usagePrefixSetthemeModern: "⚠️ *Usage:* `{prefix}settheme <modern|classic|minimal>`\n\n_Current active theme:_ *{active}*",
  invalidThemeArgsAvailable: "Invalid theme: *\"{args}\"*.\nAvailable options: `modern`, `classic`, `minimal`.",
  botDesignThemeUpdated: `✅ *BOT DESIGN THEME UPDATED!*

• *Active Theme:* _{input}_

_All system messages and menus will now adapt dynamically._`,
};

export default {
  name: 'settheme',
  aliases: ['theme'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    if (!args[0]) {
      const active = themeManager.getTheme();
      return await m.reply(fill(TEXT.usagePrefixSetthemeModern, { prefix: p, active: active.toUpperCase() }));
    }

    const input = args[0].toLowerCase();
    const updated = themeManager.setTheme(input);

    if (!updated) {
      return await m.reply.error(fill(TEXT.invalidThemeArgsAvailable, { args: args[0] }));
    }

    await m.reply(fill(TEXT.botDesignThemeUpdated, { input: input.toUpperCase() }));
  }
};
