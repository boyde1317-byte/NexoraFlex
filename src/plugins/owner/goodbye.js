import { greetingConfig } from '../../greetings/greetingConfig.js';
import { db } from '../../database/db.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Toggle goodbye messages on or off (per-group or global).",
  globalStatus: "*Global:* {globalStatus}",
  groupStatusGlobalDefault: `*This Group:* {groupStatus}
*Global Default:* {globalStatus}`,
  infoUsagePrefixGoodbye: "{info}\n\nUsage:\n• `{prefix}goodbye on` — Enable {scope}\n• `{prefix}goodbye off` — Disable {scope}\n\nIn a group, toggles per-group. In DM, toggles the global default.",
  goodbyeControls: "GOODBYE CONTROLS",
  onlyOwnerCanChange: "Only the owner can change the global default. In a group, any admin can toggle it for that group.",
  goodbyeMessagesAreNow: "👋 Goodbye messages are now *{state}* in *this group*!",
  globalGoodbyeNotificationsAre: "👋 Global goodbye notifications are now *{state}*!",
};

export default {
  name: 'goodbye',
  aliases: ['gb'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    admin: true
  },
  cooldown: 2000,
  execute: async ({ m, args, prefix, isOwner }) => {
    const p = prefix || '.';
    const opt = args[0] ? args[0].toLowerCase() : null;

    if (!opt || (opt !== 'on' && opt !== 'off')) {
      // Show both per-group and global status
      const globalStatus = greetingConfig.getGoodbyeEnabled() ? 'ON' : 'OFF';
      let info = fill(TEXT.globalStatus, { globalStatus: globalStatus });

      if (m.isGroup) {
        const groupData = db.getGroup(m.from);
        const groupStatus = groupData.goodbye ? 'ON' : 'OFF';
        info = fill(TEXT.groupStatusGlobalDefault, { groupStatus: groupStatus, globalStatus: globalStatus });
      }

      return await m.reply.info(
        fill(TEXT.infoUsagePrefixGoodbye, { info: info, prefix: p, scope: m.isGroup ? 'in this group' : 'globally' }),
        TEXT.goodbyeControls
      );
    }

    // Global default (DM) stays owner-only.
    if (!m.isGroup && !isOwner) {
      return await m.reply.warn(TEXT.onlyOwnerCanChange);
    }

    const enabled = opt === 'on';

    if (m.isGroup) {
      // Per-group toggle
      db.setGroup(m.from, { goodbye: enabled });
      await m.reply.success(fill(TEXT.goodbyeMessagesAreNow, { state: enabled ? 'ENABLED' : 'DISABLED' }));
    } else {
      // Global toggle (DM context)
      greetingConfig.setGoodbyeEnabled(enabled);
      await m.reply.success(fill(TEXT.globalGoodbyeNotificationsAre, { state: enabled ? 'ENABLED' : 'DISABLED' }));
    }
  }
};
