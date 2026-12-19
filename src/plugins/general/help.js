import { selectMenu, mixedCard } from '../../lib/interactiveKit.js';
import { sendListCard } from '../../lib/richContent.js';
import { toSmallcaps } from '../../lib/text.js';
import {
  buildCategoryIndex, matchCategory, resolveCommand,
  categoryEmoji, titleize,
} from '../../lib/commandDirectory.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Browse command categories.',
  noCommands: 'No commands are loaded. Use {prefix}menu to check the bot state.',
  commandsWord: 'commands',
  commandsTitle: 'Commands',
  categoryHint: 'Tap a command for its full detail page (usage, aliases, cooldown, copy button).',
  categoryText: '{emoji} *{category}* — *{count}* {commands}\n\n{hint}',
  categoryTitle: '✦ {category} ✦',
  categorySubtitle: '{count} {commands}',
  back: 'back',
  menuWord: 'menu',
  categoryFooter: '{back}: {prefix}help • {menu}: {prefix}menu',
  commandsButton: '📂 {label}',
  sectionTitle: '{emoji} {category} ({count})',
  allCategories: 'All Categories',
  allCategoriesButton: '⬅️ {label}',
  fullMenu: 'Full Menu',
  fullMenuButton: '🏠 Back to main menu',
  commandRow: '▸ *{name}*{description}',
  infoTitle: '{botName} • {name}',
  none: 'none',
  other: 'other',
  categoryLabel: 'Category',
  aliasesLabel: 'Aliases',
  cooldownLabel: 'Cooldown',
  usageLabel: 'Usage',
  detailText: '⚡ *{name}*\n\n{description}\n\n📂 {categoryLabel}: *{category}*\n🏷️ {aliasesLabel}: *{aliases}*\n⏳ {cooldownLabel}: *{cooldown}*\n🔖 {usageLabel}: *{prefix}{name}*',
  detailFooter: 'copy the command, paste it in chat and add your arguments',
  copyCommand: 'Copy Command',
  copyButton: '📋 {label}',
  categoryButton: '📂 {label}',
  detailPlain: '⚡ *{name}*\n{description}\n\n📂 Category: {category}\n🏷️ Aliases: {aliases}\n⏳ Cooldown: {cooldown}\n🔖 Usage: {prefix}{name}',
  notFound: 'No category or command called *{token}*. Try `{prefix}help` for the full directory.',
  categoriesTitle: 'Command Categories',
  categoriesTitleWord: 'Categories',
  pickerHint: 'Every command is one tap away: category → command → detail page.',
  pickerText: '✦ *{title}* ✦\n\n{hint}',
  pickerTitle: '✦ {botName} ✦',
  categoriesWord: 'categories',
  pickerSubtitle: '{categories} {categoriesWord} • {total} {commands}',
  fullMenuLower: 'full menu',
  chain: 'categories → commands → details',
  pickerFooter: '{fullMenu}: {prefix}menu • {chain}',
  browseCategories: 'Browse Categories',
  browseButton: '📂 {label}',
  listHeader: '❖ {botName} Command Categories',
  listFooter: 'Use {prefix}help for the full list • © {botName} by {creator}',
  plainRow: '▸ {emoji} {category} ({count})\n   {preview}{more}',
};

export default {
  name: 'help',
  aliases: ['categories', 'modules'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const token = (args[0] || '').toLowerCase();
    const byCat = buildCategoryIndex();

    if (!byCat.size) {
      return await m.reply.error(fill(TEXT.noCommands, { prefix: p }));
    }

    const cat = matchCategory(token, byCat);
    if (cat) {
      const cmds = byCat.get(cat);
      try {
        const sent = await selectMenu(sock, m.from, {
          text: fill(TEXT.categoryText, {
            emoji: categoryEmoji(cat), category: toSmallcaps(titleize(cat)),
            count: cmds.length, commands: toSmallcaps(TEXT.commandsWord),
            hint: toSmallcaps(TEXT.categoryHint),
          }),
          title: fill(TEXT.categoryTitle, { category: toSmallcaps(titleize(cat)) }),
          subtitle: fill(TEXT.categorySubtitle, { count: cmds.length, commands: toSmallcaps(TEXT.commandsWord) }),
          footer: fill(TEXT.categoryFooter, { back: toSmallcaps(TEXT.back), menu: toSmallcaps(TEXT.menuWord), prefix: p }),
        }, fill(TEXT.commandsButton, { label: toSmallcaps(TEXT.commandsTitle) }), [
          {
            title: fill(TEXT.sectionTitle, { emoji: categoryEmoji(cat), category: titleize(cat), count: cmds.length }),
            rows: cmds.slice(0, 25).map(c => ({
              id:    `${p}help ${c.name}`,
              title: c.name,
              description: String(c.description || '').slice(0, 60),
            })),
          },
        ], [
          { label: fill(TEXT.allCategoriesButton, { label: toSmallcaps(TEXT.allCategories) }), cmd: `${p}help` },
          { label: fill(TEXT.fullMenuButton, { label: toSmallcaps(TEXT.fullMenu) }), cmd: `${p}menu` },
        ], { quoted: m });
        if (sent) return;
      } catch (err) {
        console.warn('[help] category picker failed, text fallback:', err.message);
      }
      return await m.reply.info(
        cmds.map(c => fill(TEXT.commandRow, { name: c.name, description: c.description ? `\n   ${c.description}` : '' })).join('\n'),
        fill(TEXT.infoTitle, { botName: brand.name, name: titleize(cat) })
      );
    }

    const cmd = token ? resolveCommand(token) : null;
    if (cmd) {
      const aliases = (cmd.aliases || []).length
        ? cmd.aliases.join(', ')
        : TEXT.none;
      const cooldown = cmd.cooldown
        ? `${Math.round(cmd.cooldown / 1000)}s`
        : TEXT.none;
      try {
        const sent = await mixedCard(sock, m.from, {
          text: fill(TEXT.detailText, {
            name: cmd.name, description: cmd.description || strings.menu.noDescription,
            categoryLabel: toSmallcaps(TEXT.categoryLabel), category: cmd.category || TEXT.other,
            aliasesLabel: toSmallcaps(TEXT.aliasesLabel), aliases,
            cooldownLabel: toSmallcaps(TEXT.cooldownLabel), cooldown,
            usageLabel: toSmallcaps(TEXT.usageLabel), prefix: p,
          }),
          footer: toSmallcaps(TEXT.detailFooter),
        }, [
          { kind: 'copy', label: fill(TEXT.copyButton, { label: toSmallcaps(TEXT.copyCommand) }), value: `${p}${cmd.name} ` },
          { kind: 'action', label: fill(TEXT.categoryButton, { label: toSmallcaps(cmd.category ? titleize(cmd.category) : TEXT.categoryLabel) }), cmd: `${p}help ${cmd.category || TEXT.other}` },
          { kind: 'action', label: fill(TEXT.allCategoriesButton, { label: toSmallcaps(TEXT.allCategories) }), cmd: `${p}help` },
        ], { quoted: m });
        if (sent) return;
      } catch (err) {
        console.warn('[help] detail card failed, text fallback:', err.message);
      }
      return await m.reply.info(
        fill(TEXT.detailPlain, {
          name: cmd.name, description: cmd.description || '', category: cmd.category || TEXT.other,
          aliases, cooldown, prefix: p,
        }),
        fill(TEXT.infoTitle, { botName: brand.name, name: cmd.name })
      );
    }

    if (token) {
      return await m.reply.error(
        fill(TEXT.notFound, { token, prefix: p })
      );
    }

    const rows = [...byCat.entries()].map(([c, cmds]) => ({
      id:    `${p}help ${c}`,
      title: fill(TEXT.sectionTitle, { emoji: categoryEmoji(c), category: titleize(c), count: cmds.length }),
      description: cmds.slice(0, 4).map(x => x.name).join(', ') + (cmds.length > 4 ? ` … +${cmds.length - 4}` : ''),
    }));

    const totalCmds = [...byCat.values()].reduce((n, list) => n + list.length, 0);
    try {
      const sent = await selectMenu(sock, m.from, {
        text: fill(TEXT.pickerText, {
          title: toSmallcaps(TEXT.categoriesTitle), hint: toSmallcaps(TEXT.pickerHint),
        }),
        title: fill(TEXT.pickerTitle, { botName: toSmallcaps(brand.name) }),
        subtitle: fill(TEXT.pickerSubtitle, {
          categories: byCat.size, categoriesWord: toSmallcaps(TEXT.categoriesWord),
          total: totalCmds, commands: toSmallcaps(TEXT.commandsWord),
        }),
        footer: fill(TEXT.pickerFooter, {
          fullMenu: toSmallcaps(TEXT.fullMenuLower), prefix: p, chain: toSmallcaps(TEXT.chain),
        }),
      }, fill(TEXT.browseButton, { label: toSmallcaps(TEXT.browseCategories) }), [
        { title: toSmallcaps(TEXT.categoriesTitleWord), rows },
      ], [
        { label: fill(TEXT.fullMenuButton, { label: toSmallcaps(TEXT.fullMenu) }), cmd: `${p}menu` },
      ], { quoted: m });
      if (sent) return;
    } catch (err) {
      console.warn('[help] category picker failed, list-card fallback:', err.message);
    }

    const listSent = await sendListCard(sock, m.from, m, {
      title: TEXT.categoriesTitle,
      rows: [...byCat.entries()].slice(0, 10).map(([c, cmds]) => {
        const shown = cmds.slice(0, 4).map(x => x.name).join(', ') + (cmds.length > 4 ? `, +${cmds.length - 4}` : '');
        return [fill(TEXT.sectionTitle, { emoji: categoryEmoji(c), category: titleize(c), count: cmds.length }), shown];
      }),
      headerText: fill(TEXT.listHeader, { botName: brand.name }),
      footer: fill(TEXT.listFooter, { prefix: p, botName: brand.name, creator: brand.creator }),
    });
    if (listSent) return;

    await m.reply.info(
      [...byCat.entries()].map(([c, cmds]) =>
        fill(TEXT.plainRow, {
          emoji: categoryEmoji(c), category: titleize(c), count: cmds.length,
          preview: cmds.slice(0, 4).map(x => x.name).join(', '),
          more: cmds.length > 4 ? `, +${cmds.length - 4}` : '',
        })
      ).join('\n\n'),
      fill(TEXT.infoTitle, { botName: brand.name, name: TEXT.categoriesTitleWord })
    );
  },
};
