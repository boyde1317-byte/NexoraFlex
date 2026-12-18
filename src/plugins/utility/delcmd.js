import { db } from '../../database/db.js';
import { deleteStickerCommand, findByCommand } from '../../lib/stickerCommand.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Delete a sticker command by name or reply. Usage: .delcmd menu or reply to a sticker with .delcmd',
  usage: 'Usage: *{prefix}delcmd <command>* or reply to the sticker whose binding you want to delete.',
  error: 'That sticker is not bound to a command.',
  error2: 'That binding is locked. Run {prefix}unlockcmd first.',
  message: 'Deleted the binding for *{prefix}{command}*',
};

function hashOf(quoted) {
  const s = quoted?.message?.stickerMessage
    ?? quoted?.message?.documentWithCaptionMessage?.message?.stickerMessage
    ?? quoted?.stickerMessage;
  if (!s) return null;
  const raw = s.fileSha256 ?? s.mediaKey ?? null;
  if (!raw) return null;
  return Buffer.isBuffer(raw) ? raw.toString('base64') : String(raw);
}

export default {
  name: 'delcmd',
  aliases: [],
  category: 'utility',
  description: TEXT.description,
  cooldown: 1500,
  permissions: { owner: true },
  execute: async ({ m, args , prefix }) => {
    const p = prefix || '.';
    const commandName = args.join(' ').trim().replace(/^\./, '').toLowerCase();
    const byName = commandName ? findByCommand(commandName) : null;
    const hash = byName?.hash || (m.quoted ? hashOf(m.quoted) : null);
    if (!hash) {
      return await m.reply.error(fill(TEXT.usage, { prefix: p }));
    }
    const store = db.data.stickerCommands || {};
    const entry = byName || store[hash];
    if (!entry) return await m.reply.error(TEXT.error);
    if (entry.locked) return await m.reply.error(fill(TEXT.error2, { prefix: p }));

    deleteStickerCommand(hash);
    return await m.reply.success(fill(TEXT.message, { prefix: p, command: entry.command || 'command' }));
  },
};
