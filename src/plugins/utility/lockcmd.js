import { db } from '../../database/db.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Lock or unlock a sticker command. Usage: reply to a sticker with .lockcmd or .unlockcmd',
  replyHint: 'Reply to the sticker whose binding you want to lock.',
  error: 'That message carries no sticker hash.',
  error2: 'That sticker is not bound to a command yet.',
  message: '{value} the binding for {prefix}{text}',
  locked: 'Locked',
  unlocked: 'Unlocked',
  fallbackCommand: 'command',
};

/** fileSha256 is stable across re-sends; mediaKey is the fallback. */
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
  name: 'lockcmd',
  aliases: ['unlockcmd'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 1500,
  permissions: { owner: true },
  execute: async ({ m, command , prefix }) => {
    const p = prefix || '.';
    const quoted = m.quoted;
    if (!quoted) return await m.reply.error(TEXT.replyHint);
    const hash = hashOf(quoted);
    if (!hash) return await m.reply.error(TEXT.error);
    const store = db.data.stickerCommands || (db.data.stickerCommands = {});
    if (!(hash in store)) return await m.reply.error(TEXT.error2);

    const locked = !/^un/i.test(String(command || 'lockcmd'));
    store[hash].locked = locked;
    await db.write?.();
    return await m.reply.success(fill(TEXT.message, { prefix: p, value: locked ? TEXT.locked : TEXT.unlocked, text: store[hash].text || store[hash].command || TEXT.fallbackCommand }));
  },
};
