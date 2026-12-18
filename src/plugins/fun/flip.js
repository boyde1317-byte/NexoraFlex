import { mixedCard } from '../../lib/interactiveKit.js';
import { withUserLock } from '../../economy/leveling.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Flip a coin. Usage: .flip [heads|tails] [bet amount]",
  invalidBetAmountUsage: "Invalid bet amount. Usage: `{prefix}flip {guess} <amount>`",
  notEnoughCoinsHave: "Not enough coins! You have {coins} but tried to bet {betAmount}.",
  coinFlipBetResult: "✦ *COIN FLIP — BET* ✦\n\n🪙 Result: *{outcome}*\nYour guess: {normalizedGuess}\n\n✅ You won! Lady luck likes you.\n🪙 +{betAmount} coins ({value} total)",
  footerNexoraCoinFlip: "NEXORA • Coin Flip",
  labelFlipAgain: "🔄 Flip Again",
  labelBalance: "💰 Balance",
  coinFlipBetResult2: "✦ *COIN FLIP — BET* ✦\n\n🪙 Result: *{outcome}*\nYour guess: {normalizedGuess}\n\n❌ You lost! The coin giveth, the coin taketh away.\n🪙 -{betAmount} coins ({value} total)",
  labelTryAgain: "🔄 Try Again",
  labelDaily: "🪙 Daily",
  coinFlipCoinLanded: "✦ *COIN FLIP* ✦\n\n🪙 The coin landed on: *{outcome}*\n{value}",
  labelBetCoins: "💰 Bet Coins",
};

export default {
  name: 'flip',
  aliases: ['coinflip', 'coin'],
  category: 'fun',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ sock, m, args, db, prefix }) => {
    const p = prefix || '.';
    const outcome = Math.random() < 0.5 ? 'Heads' : 'Tails';

    // Check if user is trying to bet
    const guess = args[0]?.toLowerCase();
    const betAmount = Math.floor(Number(parseInt(args[1], 10)));

    if (guess && ['heads', 'tails', 'h', 't'].includes(guess) && betAmount) {
      const normalizedGuess = guess.startsWith('h') ? 'Heads' : 'Tails';
      const win = outcome === normalizedGuess;

      // Sanitize: a negative bet used to pass every check and CREDIT
      // coins on a loss (free-money exploit). NaN/Infinity are rejected.
      if (!Number.isFinite(betAmount) || betAmount <= 0 || betAmount > 1000000) {
        return await m.reply.error(fill(TEXT.invalidBetAmountUsage, { prefix: (p), guess }));
      }

      // Serialize balance read+write so two rapid flips can't race the
      // balance check (double-spend).
      return await withUserLock(m.sender, async () => {
      const userData = db.getUser(m.sender);
      const coins = userData.coins ?? 0;

      if (coins < betAmount) {
        return await m.reply.error(fill(TEXT.notEnoughCoinsHave, { coins: (coins.toLocaleString()), betAmount }));
      }

      if (win) {
        db.setUser(m.sender, { coins: coins + betAmount });
        await mixedCard(sock, m.from, {
          text: fill(TEXT.coinFlipBetResult, { outcome, normalizedGuess, betAmount, value: ((coins + betAmount).toLocaleString()) }),
          footer: TEXT.footerNexoraCoinFlip,
        }, [
          { kind: 'action', label: TEXT.labelFlipAgain, cmd: `${p}flip ${guess} ${betAmount}` },
          { kind: 'action', label: TEXT.labelBalance, cmd: `${p}balance` },
        ], { quoted: m });
      } else {
        db.setUser(m.sender, { coins: coins - betAmount });
        await mixedCard(sock, m.from, {
          text: fill(TEXT.coinFlipBetResult2, { outcome, normalizedGuess, betAmount, value: ((coins - betAmount).toLocaleString()) }),
          footer: TEXT.footerNexoraCoinFlip,
        }, [
          { kind: 'action', label: TEXT.labelTryAgain, cmd: `${p}flip ${guess} ${betAmount}` },
          { kind: 'action', label: TEXT.labelDaily, cmd: `${p}daily` },
          { kind: 'action', label: TEXT.labelBalance, cmd: `${p}balance` },
        ], { quoted: m });
      }
      }); // withUserLock
    }

    await mixedCard(sock, m.from, {
      text: fill(TEXT.coinFlipCoinLanded, { outcome, value: (outcome === 'Heads' ? 'Heads I win, tails you lose. Just kidding. ☕' : 'Tails never fails. ⚡') }),
      footer: TEXT.footerNexoraCoinFlip
    }, [
      { kind: 'action', label: TEXT.labelFlipAgain, cmd: `${p}flip` },
      { kind: 'action', label: TEXT.labelBetCoins, cmd: `${p}bet flip 50` },
    ], { quoted: m });
  }
};
