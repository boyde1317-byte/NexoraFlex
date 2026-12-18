import { greetingConfig } from '../../greetings/greetingConfig.js';
import { db } from '../../database/db.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Toggle welcome messages on or off (per-group or global).",
  globalLabelGlobalStatus: "*{globalLabel}:* {globalStatus}",
  thisgroupLabelGroupStatus: `*{thisgroupLabel}:* {groupStatus}
*{globaldefaultLabel}:* {globalStatus}`,
  infoUsageLabelPrefix: "{info}\n\n*{usageLabel}:*\n• `{prefix}welcome on` — Enable {scope}\n• `{prefix}welcome off` — Disable {scope}\n\n_In a group, toggles per-group. In DM, toggles the global default._",
  welcomeControls: "WELCOME CONTROLS",
  onlyOwnerCanChange: "Only the owner can change the global default. In a group, any admin can toggle it for that group.",
  welcomeMessagesAreNow: "👋 Welcome messages are now *{state}* in *this group*!",
  globalWelcomeNotificationsAre: "👋 Global welcome notifications are now *{state}*!",
};

export default {
  name: 'welcome',
  aliases: [],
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
      const globalStatus = greetingConfig.getEnabled() ? 'ON' : 'OFF';
      let info = fill(TEXT.globalLabelGlobalStatus, { globalLabel: toSmallcaps('Global'), globalStatus: globalStatus });

      if (m.isGroup) {
        const groupData = db.getGroup(m.from);
        const groupStatus = groupData.welcome ? 'ON' : 'OFF';
        info = fill(TEXT.thisgroupLabelGroupStatus, { thisgroupLabel: toSmallcaps('This Group'), groupStatus: groupStatus, globaldefaultLabel: toSmallcaps('Global Default'), globalStatus: globalStatus });
      }

      return await m.reply.info(
        fill(TEXT.infoUsageLabelPrefix, { info: info, usageLabel: toSmallcaps('Usage'), prefix: p, scope: m.isGroup ? 'in this group' : 'globally' }),
        TEXT.welcomeControls
      );
    }

    // Global default (DM) stays owner-only.
    if (!m.isGroup && !isOwner) {
      return await m.reply.warn(TEXT.onlyOwnerCanChange);
    }

    const enabled = opt === 'on';

    if (m.isGroup) {
      // Per-group toggle
      db.setGroup(m.from, { welcome: enabled });
      await m.reply.success(fill(TEXT.welcomeMessagesAreNow, { state: enabled ? 'ENABLED' : 'DISABLED' }));
    } else {
      // Global toggle (DM context)
      greetingConfig.setEnabled(enabled);
      await m.reply.success(fill(TEXT.globalWelcomeNotificationsAre, { state: enabled ? 'ENABLED' : 'DISABLED' }));
    }
  }
};
