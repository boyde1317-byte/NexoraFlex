
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'List all sticker auto-reply texts. Usage: .listcmd',
  replyHint: '*COMMAND LIST*\n\n_No sticker auto-replies saved yet. Reply to a sticker with {prefix}setcmd2 <text> to add one._',
  message: '*COMMAND LIST*\n```\n{lines}\n```',
  note: '(Locked) {key}',
};
/**
 * listcmd.js — .listcmd — list every sticker auto-reply text binding.
 *
 * Ported from LUNA MD plugins/cmd-list.js.
 *
 * NexoraFlex has no list command for the sticker->TEXT store
 * (db.data.sticker, written by .setcmd2, read by the _cmdWithMedia
 * hook). The house .liststicker lists sticker->COMMAND bindings
 * (db.data.stickerCommands) — a different store, so there is no clash.
 *
 * Differences from the LUNA original:
 *   - NexoraFlex plugin contract; `m.chat` -> `m.from`.
 *   - The store is `db.data.sticker` (lazy-created); an empty store
 *     replies that nothing is saved yet instead of an empty list.
 *   - Mentions are dropped: the stored texts are shown as-is.
 */
export default {
  name: 'listcmd',
  aliases: [],
  category: 'utility',
  description: TEXT.description,
  cooldown: 1500,
  execute: async ({ m, db , prefix }) => {
    const p = prefix || '.';
    const sticker = db.data.sticker || {};
    const entries = Object.entries(sticker);
    if (!entries.length) return m.reply(fill(TEXT.replyHint, { prefix: p }));
    const lines = entries.map(([key, value], index) =>
      `${index + 1}. ${value.locked ? fill(TEXT.note, { key }) : key} : ${value.text}`);
    return m.reply(fill(TEXT.message, { lines: lines.join('\n') }).trim());
  },
};
