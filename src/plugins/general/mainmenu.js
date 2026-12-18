import brand from '../../../config/brand.js';
import { getDisplayName } from '../../lib/displayName.js';
import { buildCategoryIndex, matchCategory, titleize } from '../../lib/commandDirectory.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Plain-text list of all commands grouped by category.',
  noCommands: 'No commands are loaded right now.',
  header: '──────────────────\n\n*USER*\n- `Name:` {name}\n- `Status:` {status}\n- `Level:` {level} • `XP:` {xp} • `Coins:` {coins}\n\n──────────────────\n\n*INFORMATION*\n- `Bot Name:` {botName}\n- `Developer:` {developer}\n{versionLine}- `Prefix:` {prefix}\n\n──────────────────',
  versionLine: '- `Version:` {version}\n',
  unknownCategory: '{header}\n\nUnknown category: *{category}*\n\nAvailable: {available}\n\nUsage: {prefix}mainmenu [category]',
  section: '*ᗢ {category}* ({count})\n{commands}{more}',
  more: '\n...and {count} more — {prefix}help {category}',
  report: '{header}\n\n{sections}\n\n──────────────────\n*Total:* {total} commands • Type {prefix}help <command> for details',
  roles: { developer: 'Developer', premium: 'Premium User' },
};

const MAX_PER_CATEGORY = 20;

export default {
  name: 'mainmenu',
  aliases: ['mainhelp'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args, prefix, db, isOwner }) => {
    const p = prefix || '.';
    const byCat = buildCategoryIndex();
    if (!byCat.size) {
      return m.reply(TEXT.noCommands);
    }

    const user = db.getUser(m.sender);
    const name = await getDisplayName(sock, m.sender);
    const status = m.sender.split('@')[0] === '233554213856'
      ? TEXT.roles.developer
      : isOwner ? strings.menu.roleOwner : user.premium ? TEXT.roles.premium : strings.menu.roleMember;
    const botName = brand.name;
    const version = brand.version || '';

    const header = fill(TEXT.header, {
      name, status, level: user.level || 0,
      xp: (user.xp || 0).toLocaleString(), coins: (user.coins || 0).toLocaleString(),
      botName, developer: brand.creator,
      versionLine: version ? fill(TEXT.versionLine, { version }) : '',
      prefix: p,
    });

    const token = (args[0] || '').toLowerCase();
    const singleCat = token ? matchCategory(token, byCat) : null;
    if (token && !singleCat) {
      const cats = [...byCat.keys()].join(', ');
      return m.reply(fill(TEXT.unknownCategory, { header, category: token, available: cats, prefix: p }));
    }

    const catsToShow = singleCat ? [[singleCat, byCat.get(singleCat)]] : [...byCat.entries()];
    const sections = catsToShow.map(([cat, cmds]) => {
      const names = cmds.map((c) => c.name);
      const shown = names.slice(0, MAX_PER_CATEGORY);
      const extra = names.length - shown.length;
      return fill(TEXT.section, {
        category: titleize(cat), count: names.length,
        commands: shown.map((n) => `- ${p}${n}`).join('\n'),
        more: extra > 0 ? fill(TEXT.more, { count: extra, prefix: p, category: cat }) : '',
      });
    });

    await m.reply(fill(TEXT.report, {
      header, sections: sections.join('\n\n'),
      total: [...byCat.values()].reduce((s, c) => s + c.length, 0), prefix: p,
    }));
  },
};
