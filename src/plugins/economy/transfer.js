/**
 * transfer.js — .transfer / .tf — send coins to another user.
 *
 * Ported from LUNA MD plugins/rpg-mentransfer.js.
 * Differences from the original:
 *   - `global.db.data.users` -> the execute-context `db` (db.data.users).
 *   - The original's DevMode error-report-to-owner block and the
 */
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Transfer coins to another user. Usage: .transfer 100 @user",
  tagSomeoneTypeTheir: "Tag someone, or type their number!",
  youCannotTransferCoins: "You cannot transfer coins to yourself.",
  youDoNotHave: "You do not have enough coins to transfer {count}. Your balance: {coins}.",
  failedTransfer: "Failed to transfer.",
  successfullyTransferredCountCoins: "Successfully transferred {count} coins to @{mention}.",
  usage: "Example: *{prefix}transfer 100 @user*\n(or *{prefix}transfer coins 100 @user*)",
};

export default {
  name: 'transfer',
  aliases: ['tf'],
  category: 'economy',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args, prefix, db }) => {
    const usage = fill(TEXT.usage, { prefix });

    // Accept: transfer 100 @user | transfer coins 100 @user | transfer money 100 @user
    let rest = [...(args || [])];
    if (rest[0] && /^(coins?|money)$/i.test(rest[0])) rest.shift();
    if (rest.length < 2) return m.reply(usage);

    const count = Math.min(9999999, Math.max(parseInt(rest[0], 10) || 0, 1));
    const who =
      m.mentionedJid?.[0] ||
      (rest[1] ? rest[1].replace(/[^0-9]/g, '') + '@s.whatsapp.net' : null);
    if (!who || who === '@s.whatsapp.net') return m.reply(TEXT.tagSomeoneTypeTheir);
    if (who === m.sender) return m.reply(TEXT.youCannotTransferCoins);

    const users = db?.data?.users || {};
    const me = users[m.sender] || (users[m.sender] = { coins: 0 });
    const target = users[who] || (users[who] = { coins: 0 });
    me.coins = me.coins || 0;
    target.coins = target.coins || 0;

    if (me.coins < count) {
      return m.reply(fill(TEXT.youDoNotHave, { count, coins: (me.coins) }));
    }
    try {
      me.coins -= count;
      target.coins += count;
      await sock.sendMessage(m.from, {
        text: fill(TEXT.successfullyTransferredCountCoins, { count, mention: (who.split('@')[0]) }),
        mentions: [who],
      }, { quoted: m });
      return;
    } catch (e) {
      me.coins += count;
      console.error('[transfer]', e);
      return m.reply(TEXT.failedTransfer);
    }
  },
};
