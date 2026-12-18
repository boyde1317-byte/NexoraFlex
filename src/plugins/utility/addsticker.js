import { getQuotedStickerHash, addStickerCommand, findByCommand } from '../../lib/stickerCommand.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { client } from '../../core/client.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Map a sticker to a bot command. Reply to a sticker with .addsticker <command>',
  usage: 'Usage: reply to a sticker with *{prefix}addsticker <command>*\nExample: `{prefix}addsticker menu`',
  empty: 'No command named *{commandName}* exists.\nCheck the name and try again.',
  failed: '*{prefix}{name}* is owner-only and cannot be mapped to a sticker.\nStickers can be forwarded, so owner commands stay typed-only.',
  replyHint: 'Please *reply to a sticker* to register it.',
  replyHint2: 'The command *{commandName}* is already mapped to a sticker.\nUse *{prefix}delsticker* (reply to that sticker) to remove it first.',
  message: 'Sticker registered → *{prefix}{resolvedName}*\nSend that sticker anytime to trigger the command.',
};

export default {
  name: 'addsticker',
  aliases: ['setsticker'],
  category: 'utility',
  description: TEXT.description,
  permissions: { owner: true },

  execute: async ({ m, args , prefix }) => {
    const p = prefix || '.';
    const commandName = args[0]?.replace(/^\./, '').toLowerCase();

    if (!commandName) {
      return m.reply.warn(
        fill(TEXT.usage, { prefix: p })
      );
    }

    // Only existing, non-owner commands can be sticker shortcuts.
    // A sticker is forwardable and its content hash is stable across
    // re-sends, so mapping an owner-only command would hand a trigger
    // for it to anyone who receives the sticker. The message handler
    // also enforces permissions on sticker triggers, but the mapping
    // itself must never be created. Unknown names are rejected so a
    // typo does not create a dead mapping. Resolve aliases to the
    // canonical command name so one command cannot be mapped twice
    // under two different names.
    const resolvedName = client.aliases.get(commandName) ?? commandName;
    const target = client.commands.get(resolvedName);
    if (!target) {
      return m.reply.error(
        fill(TEXT.empty, { commandName })
      );
    }
    const targetPerms = target.permissions || {};
    if (targetPerms.owner ?? target.ownerOnly ?? false) {
      return m.reply.error(
        fill(TEXT.failed, { prefix: p, name: target.name })
      );
    }

    const hash = getQuotedStickerHash(m);
    if (!hash) {
      return m.reply.error(TEXT.replyHint);
    }

    const existing = findByCommand(resolvedName);
    if (existing) {
      return m.reply.error(
        fill(TEXT.replyHint2, { prefix: p, commandName })
      );
    }

    await withReactionStatus(m, async () => {
      addStickerCommand(hash, resolvedName, m.sender);
      await m.reply.success(fill(TEXT.message, { prefix: p, resolvedName }));
    });
  }
};
