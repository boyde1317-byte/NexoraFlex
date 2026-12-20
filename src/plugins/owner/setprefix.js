import { db } from '../../database/db.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { getPrefixSettings } from '../../lib/store.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Set, toggle, or disable the command prefix. Usage: .prefix <symbol|none|toggle|reset>",
  noneCommandsDoNot: "None — commands do not require a prefix (the default prefix is still optional)",
  prefixSettings: "Prefix Settings",
  currentLabel: "Current: {label}",
  commandSymbolSetOne: "  `{command} <symbol>` — set one prefix",
  commandSetMultiplePrefixes: "  `{command} ! . /` — set multiple prefixes",
  commandNoneDoNot: "  `{command} none` — do not require a prefix",
  commandToggleSwitchBetween: "  `{command} toggle` — switch between the default prefix and none",
  commandResetRestoreDefaults: "  `{command} reset` — restore defaults (! . /)",
  restoreDefaultWhilePrefixless: "To restore the default while prefixless, send `prefix .`.",
  prefixEnabledCommandsCan: "Prefix enabled: `.`. Commands can use `.help` again.",
  prefixRequirementDisabledCommands: "Prefix requirement disabled. Commands work without a prefix; `.` remains optional. Send `prefix .` to restore it later.",
  prefixRequirementDisabledCommands2: "Prefix requirement disabled. Commands work without a prefix; the default `.` prefix remains optional. Send `prefix .` to restore it.",
  prefixesResetDefaults: "Prefixes reset to defaults: `!`, `.`, `/`",
  invalidPrefixEsList: "Invalid prefix(es): `{list}`\nPrefixes must be 1–3 characters and contain no letters or numbers.",
  usageCommandSymbolNone: "Usage: `{command} <symbol|none|toggle|reset>`",
  commandPrefixesUpdatedList: "Command prefixes updated: {list}",
};

const DEFAULT_PREFIXES = ['!', '.', '/'];
const NO_PREFIX_WORDS = new Set(['none', 'off', 'disable', 'disabled', 'noprefix', 'no-prefix']);

export default {
  name: 'setprefix',
  aliases: ['prefix'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 2000,
  permissions: { owner: true },
  execute: async ({ m, args, sock }) => {
    const current = getPrefixSettings(sock);
    const trigger = current.noPrefix ? '' : current.displayPrefix;
    const command = `${trigger}prefix`;
    const input = args[0]?.toLowerCase();

    if (!input) {
      const label = current.noPrefix
        ? TEXT.noneCommandsDoNot
        : current.prefixes.map(prefix => `\`${prefix}\``).join(', ');
      return await m.reply(
        asciiBuilder.box(TEXT.prefixSettings, [
          fill(TEXT.currentLabel, { label: label }),
          '',
          'Usage:',
          fill(TEXT.commandSymbolSetOne, { command: command }),
          fill(TEXT.commandSetMultiplePrefixes, { command: command }),
          fill(TEXT.commandNoneDoNot, { command: command }),
          fill(TEXT.commandToggleSwitchBetween, { command: command }),
          fill(TEXT.commandResetRestoreDefaults, { command: command }),
          current.noPrefix ? TEXT.restoreDefaultWhilePrefixless : '',
        ].filter(Boolean))
      );
    }

    if (input === 'toggle') {
      const next = current.noPrefix ? ['.'] : [];
      db.setSessionSettings(sock, { prefix: next });
      return await m.reply.success(current.noPrefix
        ? TEXT.prefixEnabledCommandsCan
        : TEXT.prefixRequirementDisabledCommands);
    }

    if (NO_PREFIX_WORDS.has(input)) {
      db.setSessionSettings(sock, { prefix: [] });
      return await m.reply.success(
        TEXT.prefixRequirementDisabledCommands2
      );
    }

    if (input === 'reset') {
      db.setSessionSettings(sock, { prefix: DEFAULT_PREFIXES });
      return await m.reply.success(TEXT.prefixesResetDefaults);
    }

    const newPrefixes = args.map(value => value.trim()).filter(Boolean);
    const invalid = newPrefixes.filter(prefix => prefix.length > 3 || /[a-zA-Z0-9]/.test(prefix));
    if (invalid.length > 0) {
      return await m.reply.error(
        fill(TEXT.invalidPrefixEsList, { list: invalid.join(', ') })
      );
    }

    const uniquePrefixes = [...new Set(newPrefixes)];
    if (!uniquePrefixes.length) {
      return await m.reply.error(fill(TEXT.usageCommandSymbolNone, { command: command }));
    }

    db.setSessionSettings(sock, { prefix: uniquePrefixes });
    return await m.reply.success(
      fill(TEXT.commandPrefixesUpdatedList, { list: uniquePrefixes.map(prefix => `\`${prefix}\``).join(', ') })
    );
  },
};
