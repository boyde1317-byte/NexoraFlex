/**
 * bet2.js — .bet2 <amount|all> — gamble coins against the bot's roll.
 *
 * Ported from LUNA MD plugins/rpg-bet.js. You roll 0-70, the bot rolls
 * bonus. Named bet2 because NEXORA MD already ships .bet (flip/dice/slots
 * Differences from the LUNA original:
 *   - global.db.data.users[m.sender] -> ctx db.getUser(m.sender); money
 *     -> coins; db.save() persists the result.
 */
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Gamble coins against the bot. Usage: .bet2 <amount|all> — beat the bot roll to win.",
  youDoNotHave: "You do not have enough coins!",
  betAtLeastCoin: "Bet at least 1 coin.",
  botBotStatusText: "*Bot:* {bot}\n*You:* {you}\n\nYou *{status}*, you {text}\nBalance: {coins} coins",
  anErrorOccurredCancelled: "An error occurred (cancelled).",
  wonCoinsAmountingAmount: "Won coins amounting to *+{amount}*",
  lostCoinsAmountingAmount: "Lost coins amounting to *-{amount}*",
  gotCoinsBonus: "Got coins *+{bonus}*",
};

export default {
  name: 'bet2',
  aliases: [],
  category: 'games',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, db, args }) => {
    try {
      const user = db.getUser(m.sender);
      const coins = user.coins ?? 0;
      let amount = args[0] && /^\d+$/.test(args[0]) ? Math.max(parseInt(args[0], 10), 1) : /all/i.test(args[0] ?? '') ? Math.floor(coins) : 1;

      if (coins < amount) return await m.reply(TEXT.youDoNotHave);
      if (amount < 1) return await m.reply(TEXT.betAtLeastCoin);

      const bot = Math.ceil(Math.random() * 91);
      const you = Math.floor(Math.random() * 71);

      let status;
      let text;
      if (you > bot) {
        user.coins = coins + amount;
        status = 'Win';
        text = fill(TEXT.wonCoinsAmountingAmount, { amount });
      } else if (you < bot) {
        user.coins = coins - amount;
        status = 'Lose';
        text = fill(TEXT.lostCoinsAmountingAmount, { amount });
      } else {
        const bonus = Math.floor(amount / 1.5);
        user.coins = coins + bonus;
        status = 'Draw';
        text = fill(TEXT.gotCoinsBonus, { bonus });
      }
      db.save();

      await m.reply(fill(TEXT.botBotStatusText, { bot, you, status, text, coins: (user.coins) }).trim());
    } catch (e) {
      console.error('[bet2]', e);
      await m.reply(TEXT.anErrorOccurredCancelled);
    }
  },
};
