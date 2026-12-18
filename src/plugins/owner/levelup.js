import { db } from '../../database/db.js';
import { config } from '../../../config/index.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Toggle the level-up announcement card (per-group or global). Usage: .levelup on|off",
  levelUpAnnouncementGlobal: "*Level-up Announcement — Global:* {global}",
  groupStateGlobalDefault: `*This Group:* {state}

*Global Default:* {global}`,
  infoUsagePrefixLevelup: "{info}\n\nUsage:\n• `{prefix}levelup on` — Enable {scope}\n• `{prefix}levelup off` — Disable {scope}\n\nIn a group, toggles per-group. In DM, toggles the global default.",
  levelUpControls: "LEVEL-UP CONTROLS",
  levelUpAnnouncementsAre: "🎉 Level-up announcements are now *{state}* in *this group*! Users still level up — just quietly.",
  levelUpAnnouncementsAre2: "🎉 Level-up announcements are now *{state}* *globally* (groups can still override with `{prefix}levelup`)!",
};

export default {
  name: 'levelup',
  aliases: ['levelannounce', 'lvlup'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const opt = args[0] ? args[0].toLowerCase() : null;

    if (!opt || (opt !== 'on' && opt !== 'off')) {
      const envDefault = config.xp.levelUpAnnounce ? 'ON' : 'OFF';
      const globalFlag = db.getSettings().levelUpAnnounce;
      const global = globalFlag === undefined ? `${envDefault} (default)` : globalFlag ? 'ON' : 'OFF';
      let info = fill(TEXT.levelUpAnnouncementGlobal, { global: global });

      if (m.isGroup) {
        const groupFlag = db.getGroup(m.from).levelUp;
        info =
          fill(TEXT.groupStateGlobalDefault, { state: groupFlag === undefined ? `${envDefault} (default)` : groupFlag ? 'ON' : 'OFF', global: global });
      }

      return await m.reply.info(
        fill(TEXT.infoUsagePrefixLevelup, { info: info, prefix: p, scope: m.isGroup ? 'in this group' : 'globally' }),
        TEXT.levelUpControls
      );
    }

    const enabled = opt === 'on';

    if (m.isGroup) {
      db.setGroup(m.from, { levelUp: enabled });
      await m.reply.success(
        fill(TEXT.levelUpAnnouncementsAre, { state: enabled ? 'ENABLED' : 'DISABLED' })
      );
    } else {
      db.setSettings({ levelUpAnnounce: enabled });
      await m.reply.success(
        fill(TEXT.levelUpAnnouncementsAre2, { state: enabled ? 'ENABLED' : 'DISABLED', prefix: p })
      );
    }
  },
};
