import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Hot-reload all plugins, or restart the container with .restart2 hard. Owner only.",
  hardRestartSavingDatabase: "🔌 *Hard Restart: Saving database and terminating process for container reboot...*",
  hotReloadClearingRe: "🔄 *Hot-Reload: Clearing and re-importing all command files...*",
  allPluginsReloadedSuccessfully: "✅ *All plugins reloaded successfully!* Bot is updated without connection loss.\n\n_Tip: Run `{prefix}restart2 hard` to completely reboot the bot container._",
  hotReloadFailedError: "*Hot-reload failed:* {error}",
};

export default {
  name: 'restart2',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, args, prefix, db, client }) => {
    const p = prefix || '.';
    const isHardRestart = args.includes('hard');

    if (isHardRestart) {
      await m.reply(TEXT.hardRestartSavingDatabase);
      try { db?.save(); } catch (_) {}
      setTimeout(() => {
        process.exit(0);
      }, 1000);
      return;
    }

    await m.reply(TEXT.hotReloadClearingRe);
    try {
      db?.save();
      await client.loadPlugins();
      await m.reply(
        fill(TEXT.allPluginsReloadedSuccessfully, { prefix: p })
      );
    } catch (err) {
      await m.reply.error(fill(TEXT.hotReloadFailedError, { error: err.message }));
      throw err;
    }
  },
};
