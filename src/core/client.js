import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { walkDirSync } from '../lib/utils.js';
import { fill } from '../../config/strings.js';

// Edit text here
const TEXT = { legacyPlugin: '{name} legacy plugin' };

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

/** Adapt Rem-style `export default handler` plugins to Nexora's contract. */
function adaptLegacyHandler(handler, filePath) {
  if (typeof handler !== 'function' || !handler.command) return handler;
  const name = path.basename(filePath, path.extname(filePath)).toLowerCase();
  return {
    name,
    aliases: [],
    category: handler.tags?.[0] || 'legacy',
    description: Array.isArray(handler.help) ? handler.help[0] : fill(TEXT.legacyPlugin, { name }),
    permissions: handler.owner ? { owner: true } : undefined,
    execute: async ({ m, sock, args, prefix, command }) => handler(m, {
      conn: sock,
      text: args?.join(' ') || '',
      args: args || [],
      command: command || name,
      usedPrefix: prefix || '.',
      prefix: prefix || '.',
    }),
  };
}

export const client = {
  commands:  new Map(),
  aliases:   new Map(),
  cooldowns: new Map(),
  socket:    null,

  // ── Plugin lifecycle tracking ──────────────────────────────────────────────
  _pluginStats: new Map(),
  _pluginContext: null,
  _pluginLoadFailures: [],

  /**
   * Get per-plugin usage statistics.
   * @returns {Record<string, {executions: number, errors: number, lastUsed: number|null}>}
   */
  getPluginStats() {
    const result = {};
    for (const [name, stats] of this._pluginStats) {
      result[name] = { ...stats };
    }
    return result;
  },

  /**
   * Record a plugin execution for stats tracking.
   * @param {string} name - Plugin name
   * @param {boolean} hadError - Whether the execution threw an error
   */
  recordExecution(name, hadError = false) {
    if (!this._pluginStats.has(name)) {
      this._pluginStats.set(name, { executions: 0, errors: 0, lastUsed: null });
    }
    const stats = this._pluginStats.get(name);
    stats.executions++;
    if (hadError) stats.errors++;
    stats.lastUsed = Date.now();
  },

  /**
   * Build and cache the plugin context object passed to onLoad hooks.
   */
  _getPluginContext() {
    if (this._pluginContext) return this._pluginContext;
    this._pluginContext = Object.freeze({
      client: this,
      db: null, // Will be lazily imported to avoid circular deps
      config: null,
      brand: null,
      logger: {
        info: (...args) => console.log('[PLUGIN]', ...args),
        warn: (...args) => console.warn('[PLUGIN]', ...args),
        error: (...args) => console.error('[PLUGIN]', ...args),
        debug: (...args) => console.debug('[PLUGIN]', ...args),
      },
    });
    return this._pluginContext;
  },

  async loadPlugins() {
    this.commands.clear();
    this.aliases.clear();
    // Don't clear _pluginStats — preserve across reloads

    const pluginsDir = path.resolve(__dirname, '../plugins');
    if (!fs.existsSync(pluginsDir)) {
      fs.mkdirSync(pluginsDir, { recursive: true });
    }

    const files = walkDirSync(pluginsDir).filter(f => f.endsWith('.js'));
    console.log(`\n=== Loading Plugins (${files.length} files found) ===`);

    const failed = [];
    const lifecycleHooks = [];
    const dependencyWarnings = [];
    const loadedPlugins = this._loadedPlugins = new Map(); // name -> { plugin, filePath } — kept for targeted .reload

    // ── Pass 1: Load all plugins ──────────────────────────────────────────────
    for (const filePath of files) {
      const file = path.relative(pluginsDir, filePath);
      try {
        const fileUrl  = new URL(`file://${filePath}`);
        const isDev = process.env.NODE_ENV === 'development';
        const importUrl = isDev ? `${fileUrl.href}?t=${Date.now()}` : fileUrl.href;
        const mod    = await import(importUrl);
        const plugin = adaptLegacyHandler(mod.default, filePath);

        if (!plugin || typeof plugin !== 'object') {
          const reason = 'No default export found';
          console.warn(`[PLUGIN WARN] Skipping ${file}: ${reason}`);
          failed.push({ file, reason });
          continue;
        }

        if (!plugin.name || typeof plugin.name !== 'string') {
          const reason = 'Missing or invalid "name" field';
          console.warn(`[PLUGIN WARN] Skipping ${file}: ${reason}`);
          failed.push({ file, reason });
          continue;
        }

        if (typeof plugin.execute !== 'function') {
          const reason = 'Missing "execute" function';
          console.warn(`[PLUGIN WARN] Skipping ${file}: ${reason}`);
          failed.push({ file, reason });
          continue;
        }

        const cmdName = plugin.name.toLowerCase();
        // Last registration wins — that silently shadowed the good
        // translate plugin for weeks (web/translate.js overwrote
        // ai/translate.js). Warn so duplicate names are loud, not silent.
        if (this.commands.has(cmdName)) {
          const prev = loadedPlugins.get(cmdName);
          console.warn(
            `[PLUGIN WARN] Duplicate command "${cmdName}": ${filePath} overwrites ${prev?.filePath || '(unknown)'}`
          );
        }
        // Clean stale aliases when a duplicate overwrites a previous plugin
        if (this.commands.has(cmdName)) {
          for (const [alias, target] of this.aliases) {
            if (target === cmdName) this.aliases.delete(alias);
          }
        }
        this.commands.set(cmdName, plugin);
        loadedPlugins.set(cmdName, { plugin, filePath });

        if (plugin.aliases !== undefined && !Array.isArray(plugin.aliases)) {
          const reason = 'Field "aliases" must be an Array if defined';
          console.warn(`[PLUGIN WARN] ${file}: ${reason}`);
        } else if (Array.isArray(plugin.aliases)) {
          for (const alias of plugin.aliases) {
            if (typeof alias === 'string' && alias.trim()) {
              this.aliases.set(alias.toLowerCase(), cmdName);
            }
          }
        }

        // Track lifecycle hooks
        const hooks = [];
        if (typeof plugin.onLoad === 'function') hooks.push('onLoad');
        if (typeof plugin.onUnload === 'function') hooks.push('onUnload');
        if (typeof plugin.onError === 'function') hooks.push('onError');
        if (hooks.length > 0) {
          lifecycleHooks.push({ name: cmdName, hooks, file });
        }

        // Check dependencies
        if (Array.isArray(plugin.dependencies)) {
          for (const dep of plugin.dependencies) {
            if (!this.commands.has(dep.toLowerCase())) {
              // Will check after all plugins loaded
              dependencyWarnings.push({ plugin: cmdName, missing: dep, file });
            }
          }
        }

        if (plugin.category) {
          console.log(`[OK] Loaded command: ${plugin.name} (${plugin.category})${hooks.length > 0 ? ' [lifecycle: ' + hooks.join(', ') + ']' : ''}`);
        } else {
          console.log(`[OK] Loaded hidden command: ${plugin.name}${hooks.length > 0 ? ' [lifecycle: ' + hooks.join(', ') + ']' : ''}`);
        }
      } catch (err) {
        const reason = err.message || String(err);
        console.error(`[PLUGIN ERROR] Failed to load ${file}: ${reason}`);
        failed.push({ file, reason });
      }
    }

    // ── Pass 2: Verify dependencies (now that all plugins are loaded) ────────
    const resolvedWarnings = [];
    for (const warn of dependencyWarnings) {
      if (!this.commands.has(warn.missing.toLowerCase())) {
        resolvedWarnings.push(warn);
      }
    }

    // ── Pass 3: Call onLoad hooks ─────────────────────────────────────────────
    const context = this._getPluginContext();
    for (const [name, { plugin }] of loadedPlugins) {
      if (typeof plugin.onLoad === 'function') {
        try {
          await plugin.onLoad(context);
        } catch (err) {
          console.error(`[PLUGIN LIFECYCLE] onLoad failed for ${name}:`, err.message);
        }
      }
    }

    // ── Startup summary ───────────────────────────────────────────────────────
    const loaded = this.commands.size;
    console.log(`\n=== Plugin Load Summary ===`);
    console.log(`  Total found : ${files.length}`);
    console.log(`  Successful  : ${loaded}`);
    console.log(`  Aliases     : ${this.aliases.size}`);
    console.log(`  Failed      : ${failed.length}`);
    console.log(`  Lifecycle   : ${lifecycleHooks.length} plugins with hooks`);
    if (resolvedWarnings.length > 0) {
      console.warn(`  Dependencies: ${resolvedWarnings.length} warning(s)`);
      for (const w of resolvedWarnings) {
        console.warn(`    ⚠ ${w.plugin} depends on missing "${w.missing}" (${w.file})`);
      }
    }
    if (failed.length > 0) {
      console.warn(`  Failed files:`);
      for (const { file, reason } of failed) {
        console.warn(`    ✗ ${file} — ${reason}`);
      }
    }
    this._pluginLoadFailures = failed;
    console.log(`===========================\n`);
  },

  /**
   * Reload a single plugin by name. Calls onUnload on the old plugin,
   * re-imports the file, calls onLoad on the new plugin.
   * @param {string} pluginName - Plugin name (case-insensitive)
   * @returns {Promise<boolean>} - True if reload succeeded
   */
  async reloadPlugin(pluginName) {
    const name = pluginName.toLowerCase();
    const oldPlugin = this.commands.get(name);
    if (!oldPlugin) return false;

    // Reload ONLY this plugin's file. The old approach re-imported every
    // plugin file with a cache-buster until it found the match, which
    // re-executed top-level side effects across the entire plugin tree
    // (timers, listeners) on every .reload call.
    const record = this._loadedPlugins?.get(name);
    if (!record?.filePath) {
      console.error(`[PLUGIN RELOAD] Could not find source file for ${pluginName}`);
      return false;
    }

    let mod = null;
    try {
      const fileUrl = new URL(`file://${record.filePath}`);
      const importUrl = `${fileUrl.href}?t=${Date.now()}`;
      mod = await import(importUrl);
    } catch (err) {
      console.error(`[PLUGIN RELOAD] Failed to import ${record.filePath}:`, err.message || err);
      return false;
    }

    const pluginFile = { filePath: record.filePath, mod };
    if (!pluginFile.mod?.default || pluginFile.mod.default.name?.toLowerCase() !== name) {
      console.error(`[PLUGIN RELOAD] ${record.filePath} no longer exports command "${name}" — keeping the old version`);
      return false;
    }

    // Call onUnload on old plugin
    if (typeof oldPlugin.onUnload === 'function') {
      try {
        await oldPlugin.onUnload();
      } catch (err) {
        console.error(`[PLUGIN RELOAD] onUnload failed for ${name}:`, err.message);
      }
    }

    // Remove old aliases
    for (const [alias, target] of this.aliases) {
      if (target === name) this.aliases.delete(alias);
    }

    // Install new plugin
    const newPlugin = pluginFile.mod.default;
    this.commands.set(name, newPlugin);

    if (Array.isArray(newPlugin.aliases)) {
      for (const alias of newPlugin.aliases) {
        this.aliases.set(alias.toLowerCase(), name);
      }
    }

    // Call onLoad on new plugin
    if (typeof newPlugin.onLoad === 'function') {
      try {
        await newPlugin.onLoad(this._getPluginContext());
      } catch (err) {
        console.error(`[PLUGIN RELOAD] onLoad failed for ${name}:`, err.message);
      }
    }

    console.log(`[PLUGIN RELOAD] Successfully reloaded: ${name}`);
    return true;
  },

  /**
   * Reload all plugins in a category.
   * @param {string} category - Category name (case-insensitive)
   * @returns {Promise<{success: number, fail: number, total: number}>}
   */
  async reloadCategory(category) {
    const plugins = [];
    this.commands.forEach((cmd, name) => {
      if (cmd.category?.toLowerCase() === category.toLowerCase()) {
        plugins.push(name);
      }
    });

    let success = 0, fail = 0;
    for (const name of plugins) {
      try {
        const r = await this.reloadPlugin(name);
        if (r) success++;
        else fail++;
      } catch {
        fail++;
      }
    }
    return { success, fail, total: plugins.length };
  },

  /**
   * Count commands by category.
   * @returns {Record<string, number>}
   */
  commandsCount() {
    const counts = {};
    this.commands.forEach((cmd) => {
      const cat = cmd.category || 'hidden';
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  },
};

export default client;
