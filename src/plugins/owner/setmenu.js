import { menuManager } from '../../menu/manager.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Changes the global active menu presentation style (Owner Only).",
  usagePrefixSetmenuStyle: "⚠️ *Usage:* `{prefix}setmenu <style_name_or_id>`\n\n_Example:_ `{prefix}setmenu nativeflow` or `{prefix}setmenu 4`\n_Type `{prefix}menulist` to view all styles._",
  invalidMenuStyleArgs: "Invalid menu style: *\"{args}\"*.\nType `{prefix}menulist` to view all available presentation styles.",
  menuStyleUpdatedActive: "✅ *MENU STYLE UPDATED!*\n\n• *Active Style:* _{name}_\n• *Style ID:* `{id}`\n• *Description:* _{description}_\n\n_Type `{prefix}menu` now to view your newly configured layout!_",
};

export default {
  name: 'setmenu',
  aliases: ['changestyle', 'setmenustyle'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    if (!args[0]) {
      return await m.reply(fill(TEXT.usagePrefixSetmenuStyle, { prefix: p }));
    }

    const input = args[0].toLowerCase();
    const updated = menuManager.setActiveMenu(input, m.senderNumber);

    if (!updated) {
      return await m.reply.error(fill(TEXT.invalidMenuStyleArgs, { args: args[0], prefix: p }));
    }

    const response = fill(TEXT.menuStyleUpdatedActive, { name: updated.name, id: updated.id, description: updated.description, prefix: p });

    await m.reply(response);
  }
};
