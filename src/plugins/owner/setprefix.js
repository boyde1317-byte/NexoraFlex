/**
 * setprefix.js — Change the command prefix at runtime.
 *
 * Owner-only. Prefix changes are persisted in the database and apply
 * immediately. Use `none` to make the prefix optional, or `toggle` to switch
 * between the current setting and the default prefix.
 */
import { db } from '../../database/db.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { getPrefixSettings } from '../../lib/prefixSettings.js';

const DEFAULT_PREFIXES = ['!', '.', '/'];
const NO_PREFIX_WORDS = new Set(['none', 'off', 'disable', 'disabled', 'noprefix', 'no-prefix']);

export default {
  name: 'setprefix',
  aliases: ['prefix'],
  category: 'owner',
  description: 'Set, toggle, or disable the command prefix. Usage: .prefix <symbol|none|toggle|reset>',
  cooldown: 2000,
  permissions: { owner: true },
  execute: async ({ m, args }) => {
    const current = getPrefixSettings();
    const trigger = current.noPrefix ? '' : current.displayPrefix;
    const command = `${trigger}prefix`;
    const input = args[0]?.toLowerCase();

    if (!input) {
      const label = current.noPrefix
        ? 'None — commands do not require a prefix (the default prefix is still optional)'
        : current.prefixes.map(prefix => `\`${prefix}\``).join(', ');
      return await m.reply(
        asciiBuilder.box('Prefix Settings', [
          `Current: ${label}`,
          '',
          'Usage:',
          `  \`${command} <symbol>\` — set one prefix`,
          `  \`${command} ! . /\` — set multiple prefixes`,
          `  \`${command} none\` — do not require a prefix`,
          `  \`${command} toggle\` — switch between the default prefix and none`,
          `  \`${command} reset\` — restore defaults (! . /)`,
          current.noPrefix ? 'To restore the default while prefixless, send `prefix .`.' : '',
        ].filter(Boolean))
      );
    }

    if (input === 'toggle') {
      const next = current.noPrefix ? ['.'] : [];
      db.setSettings({ prefix: next });
      return await m.reply.success(current.noPrefix
        ? 'Prefix enabled: `.`. Commands can use `.help` again.'
        : 'Prefix requirement disabled. Commands work without a prefix; `.` remains optional. Send `prefix .` to restore it later.');
    }

    if (NO_PREFIX_WORDS.has(input)) {
      db.setSettings({ prefix: [] });
      return await m.reply.success(
        'Prefix requirement disabled. Commands work without a prefix; the default `.` prefix remains optional. Send `prefix .` to restore it.'
      );
    }

    if (input === 'reset') {
      db.setSettings({ prefix: DEFAULT_PREFIXES });
      return await m.reply.success('Prefixes reset to defaults: `!`, `.`, `/`');
    }

    const newPrefixes = args.map(value => value.trim()).filter(Boolean);
    const invalid = newPrefixes.filter(prefix => prefix.length > 3 || /[a-zA-Z0-9]/.test(prefix));
    if (invalid.length > 0) {
      return await m.reply.error(
        `Invalid prefix(es): \`${invalid.join(', ')}\`\nPrefixes must be 1–3 characters and contain no letters or numbers.`
      );
    }

    const uniquePrefixes = [...new Set(newPrefixes)];
    if (!uniquePrefixes.length) {
      return await m.reply.error(`Usage: \`${command} <symbol|none|toggle|reset>\``);
    }

    db.setSettings({ prefix: uniquePrefixes });
    return await m.reply.success(
      `Command prefixes updated: ${uniquePrefixes.map(prefix => `\`${prefix}\``).join(', ')}`
    );
  },
};
