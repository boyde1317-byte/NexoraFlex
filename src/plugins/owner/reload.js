import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { client } from '../../core/client.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Hot-reload plugins without restarting the bot. Usage: .reload <plugin|category|all>",
  pluginReload: "Plugin Reload",
  prefixReloadPluginReload: "  `{prefix}reload <plugin>`  — reload a single plugin",
  prefixReloadCategoryReload: "  `{prefix}reload <category>` — reload a category",
  prefixReloadAllReload: "  `{prefix}reload all`      — reload everything",
  availableCategories: "Available categories:",
  sizeCommands: "  • {c} ({size} commands)",
  reloadedAllPluginsAfter: "Reloaded all plugins — {after} commands loaded (was {before}).",
  pluginTargetReloadedSuccessfully: "Plugin `{target}` reloaded successfully.",
  failedReloadPluginTarget: "Failed to reload plugin `{target}`.",
  pluginResolvedAliasTarget: "Plugin `{resolved}` (alias `{target}`) reloaded successfully.",
  failedReloadPluginResolved: "Failed to reload plugin `{resolved}`.",
  reloadedCategoryLabelSuccess: "Reloaded category `{label}` — {success}/{count} succeeded{value}.",
  loadedSavedPluginRelative: "Loaded saved plugin `{relativeFile}` as `{loaded}`.",
  foundRelativeFileBut: "Found `{relativeFile}`, but it could not be loaded.\n\n{reason}",
  noPluginAliasCategory: "No plugin, alias, or category named `{target}` found.\nUse `{prefix}reload` to see available options.",
  reloadFailedError: "Reload failed: {error}",
  failedCount: ", {count} failed",
};

const PLUGINS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function findPluginFile(target) {
  const requested = target.replace(/\\/g, '/').replace(/^\/+|\.js$/gi, '');
  const direct = path.resolve(PLUGINS_DIR, `${requested}.js`);
  if (direct.startsWith(`${PLUGINS_DIR}${path.sep}`) && fs.existsSync(direct)) return direct;

  const wanted = `${path.basename(requested)}.js`;
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const candidate = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(candidate);
      else if (entry.isFile() && entry.name.toLowerCase() === wanted.toLowerCase()) found.push(candidate);
    }
  };
  walk(PLUGINS_DIR);
  return found.length === 1 ? found[0] : null;
}

export default {
  name: 'reload',
  aliases: ['rl', 'hotreload'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 2000,
  permissions: { owner: true },
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';

    if (!args[0]) {
      return await m.reply(
        asciiBuilder.box(TEXT.pluginReload, [
          `Usage:`,
          fill(TEXT.prefixReloadPluginReload, { prefix: p }),
          fill(TEXT.prefixReloadCategoryReload, { prefix: p }),
          fill(TEXT.prefixReloadAllReload, { prefix: p }),
          ``,
          TEXT.availableCategories,
          ...['ai', 'anime', 'download', 'economy', 'fun', 'games', 'general', 'group', 'media', 'owner', 'utility', 'web']
            .map(c => fill(TEXT.sizeCommands, { c: c, size: client.commandsCount?.() || client.commands.size })),
        ])
      );
    }

    const target = args[0].toLowerCase();

    try {
      if (target === 'all') {
        const before = client.commands.size;
        await client.loadPlugins();
        const after = client.commands.size;
        return await m.reply.success(
          fill(TEXT.reloadedAllPluginsAfter, { after: after, before: before })
        );
      }

      // Try single plugin first
      if (client.commands.has(target)) {
        const result = await client.reloadPlugin(target);
        if (result) {
          return await m.reply.success(fill(TEXT.pluginTargetReloadedSuccessfully, { target: target }));
        }
        return await m.reply.error(fill(TEXT.failedReloadPluginTarget, { target: target }));
      }

      // Try as alias
      const resolved = client.aliases.get(target);
      if (resolved && client.commands.has(resolved)) {
        const result = await client.reloadPlugin(resolved);
        if (result) {
          return await m.reply.success(fill(TEXT.pluginResolvedAliasTarget, { resolved: resolved, target: target }));
        }
        return await m.reply.error(fill(TEXT.failedReloadPluginResolved, { resolved: resolved }));
      }

      // Try as category
      const categoryPlugins = [];
      client.commands.forEach((cmd, name) => {
        if (cmd.category === target) categoryPlugins.push(name);
      });

      if (categoryPlugins.length > 0) {
        const results = { success: 0, fail: 0 };
        for (const name of categoryPlugins) {
          try {
            const r = await client.reloadPlugin(name);
            if (r) results.success++;
            else results.fail++;
          } catch {
            results.fail++;
          }
        }
        return await m.reply.success(
          fill(TEXT.reloadedCategoryLabelSuccess, { label: toSmallcaps(target), success: results.success, count: categoryPlugins.length, value: results.fail > 0 ? fill(TEXT.failedCount, { count: results.fail }) : '' })
        );
      }

      // .sfp can create a plugin after startup. Discover that file and run a
      // full loader pass so `.reload pong` works even before `pong` exists in
      // the command/alias registry. A relative path such as
      // `.reload owner/pong.js` is accepted too.
      const savedFile = findPluginFile(target);
      if (savedFile) {
        await client.loadPlugins();
        const relativeFile = path.relative(PLUGINS_DIR, savedFile);
        const loaded = [...(client._loadedPlugins || [])]
          .find(([, record]) => path.resolve(record.filePath) === path.resolve(savedFile));
        if (loaded) {
          return await m.reply.success(fill(TEXT.loadedSavedPluginRelative, { relativeFile: relativeFile, loaded: loaded[0] }));
        }
        const failure = (client._pluginLoadFailures || [])
          .find((item) => path.normalize(item.file) === path.normalize(relativeFile));
        if (failure) {
          return await m.reply.error(
            fill(TEXT.foundRelativeFileBut, { relativeFile: relativeFile, reason: failure.reason })
          );
        }
      }

      return await m.reply.error(
        fill(TEXT.noPluginAliasCategory, { target: target, prefix: p })
      );
    } catch (err) {
      return await m.reply.error(fill(TEXT.reloadFailedError, { error: err.message }));
    }
  },
};
