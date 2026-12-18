import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { client } from '../../core/client.js';
import { db } from '../../database/db.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Hot-reloads all plugin files, or restarts the container process.",
  hardRestartSavingDatabase: "🔌 *Hard Restart: Saving database and terminating process for container reboot...*",
  hotReloadClearingRe: "🔄 *Hot-Reload: Clearing and re-importing all command files...*",
  allPluginsReloadedSuccessfully: "✅ *All plugins reloaded successfully!* Bot is updated without connection loss.\n\n_Tip: Run `{prefix}restart hard` to completely reboot the bot container._",
  hotReloadFailedError: "*Hot-reload failed:* {error}",
};

export default {
  name: 'restart',
  aliases: ['reboot'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const isHardRestart = args.includes('hard');

    if (isHardRestart) {
      await withReactionStatus(m, async () => {
        await m.reply(TEXT.hardRestartSavingDatabase);
        db.save();
        setTimeout(() => {
          process.exit(0);
        }, 1000);
      }, { clearOnSuccess: true });
    } else {
      await withReactionStatus(m, async () => {
        await m.reply(TEXT.hotReloadClearingRe);
        try {
          db.save();
          await client.loadPlugins();
          await m.reply(fill(TEXT.allPluginsReloadedSuccessfully, { prefix: p }), { contextInfo: buildEnrichedContextInfo() });
        } catch (err) {
          await m.reply.error(fill(TEXT.hotReloadFailedError, { error: err.message }));
          throw err;
        }
      });
    }
  }
};
