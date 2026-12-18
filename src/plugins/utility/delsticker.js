import { getQuotedStickerHash, getStickerCommand, deleteStickerCommand, findByCommand } from '../../lib/stickerCommand.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Remove a sticker command by name or reply. Usage: .delsticker menu or reply to the sticker',
  usage: 'Usage: *{prefix}delsticker <command>* or reply to the sticker you want to unregister.',
  error: 'That sticker has no registered command.',
  error2: 'That binding is locked. Run {prefix}unlockcmd first.',
  message: 'Removed sticker mapping for *{prefix}{command}*',
};

export default {
  name: 'delsticker',
  aliases: ['removesticker', 'unsticker'],
  category: 'utility',
  description: TEXT.description,
  permissions: { owner: true },

  execute: async ({ m, args , prefix }) => {
    const p = prefix || '.';
    const commandName = args.join(' ').trim().replace(/^\./, '').toLowerCase();
    const byName = commandName ? findByCommand(commandName) : null;
    const hash = byName?.hash || getQuotedStickerHash(m);
    if (!hash) {
      return m.reply.error(fill(TEXT.usage, { prefix: p }));
    }

    const entry = byName || getStickerCommand(hash);
    if (!entry) {
      return m.reply.error(TEXT.error);
    }

    if (entry.locked) {
      return m.reply.error(fill(TEXT.error2, { prefix: p }));
    }

    await withReactionStatus(m, async () => {
      deleteStickerCommand(hash);
      await m.reply.success(fill(TEXT.message, { prefix: p, command: entry.command }));
    });
  }
};
