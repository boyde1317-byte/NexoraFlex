import { greetingConfig } from '../../greetings/greetingConfig.js';
import { db } from '../../database/db.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Toggle welcome AND goodbye messages at once (per-group or global). Usage: .greetings on|off",
  welcomeGlobalWelcomeGoodbye: `*Welcome — Global:* {globalWelcome}
*Goodbye — Global:* {globalGoodbye}`,
  groupWelcomeStateGoodbye: `*This Group:*
• Welcome: {state}
• Goodbye: {state2}

*Global Default:*
• Welcome: {globalWelcome}
• Goodbye: {globalGoodbye}`,
  infoUsagePrefixGreetings: "{info}\n\nUsage:\n• `{prefix}greetings on` — Enable BOTH {scope}\n• `{prefix}greetings off` — Disable BOTH {scope}\n\nIn a group, toggles per-group. In DM, toggles the global default.\nIndividual: `{prefix}welcome`, `{prefix}goodbye`.",
  greetingsControls: "GREETINGS CONTROLS",
  welcomeGoodbyeMessagesAre: "👋 Welcome *and* goodbye messages are now *{state}* in *this group*!",
  globalWelcomeGoodbyeNotifications: "👋 Global welcome *and* goodbye notifications are now *{state}*!",
};

export default {
  name: 'greetings',
  aliases: ['greeting', 'greets'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const opt = args[0] ? args[0].toLowerCase() : null;

    if (!opt || (opt !== 'on' && opt !== 'off')) {
      // Show both per-group and global status
      const globalWelcome = greetingConfig.getEnabled() ? 'ON' : 'OFF';
      const globalGoodbye = greetingConfig.getGoodbyeEnabled() ? 'ON' : 'OFF';
      let info = fill(TEXT.welcomeGlobalWelcomeGoodbye, { globalWelcome: globalWelcome, globalGoodbye: globalGoodbye });

      if (m.isGroup) {
        const groupData = db.getGroup(m.from);
        info =
          fill(TEXT.groupWelcomeStateGoodbye, { state: groupData.welcome ? 'ON' : 'OFF', state2: groupData.goodbye ? 'ON' : 'OFF', globalWelcome: globalWelcome, globalGoodbye: globalGoodbye });
      }

      return await m.reply.info(
        fill(TEXT.infoUsagePrefixGreetings, { info: info, prefix: p, scope: m.isGroup ? 'in this group' : 'globally' }),
        TEXT.greetingsControls
      );
    }

    const enabled = opt === 'on';

    if (m.isGroup) {
      // Per-group toggle — both flags in one write
      db.setGroup(m.from, { welcome: enabled, goodbye: enabled });
      await m.reply.success(
        fill(TEXT.welcomeGoodbyeMessagesAre, { state: enabled ? 'ENABLED' : 'DISABLED' })
      );
    } else {
      // Global toggle (DM context)
      greetingConfig.setEnabled(enabled);
      greetingConfig.setGoodbyeEnabled(enabled);
      await m.reply.success(
        fill(TEXT.globalWelcomeGoodbyeNotifications, { state: enabled ? 'ENABLED' : 'DISABLED' })
      );
    }
  }
};
