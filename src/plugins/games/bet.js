/**
 * bet.js — Gamble coins on a coin flip or dice roll.
 *
 */
import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { withUserLock } from '../../economy/leveling.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Gamble coins. Usage: .bet flip <amount> | .bet dice <amount> | .bet slots <amount>",
  pickPoisonPrefixBet: "Pick your poison:\n• `{prefix}bet flip <amount>` — 50/50, 2x payout\n• `{prefix}bet dice <amount>` — win on 4+, 1.5x payout\n• `{prefix}bet slots <amount>` — 3-reel slots, up to {minBet}x jackpot 💎\n\nMin bet: {minBet} 🪙 • Max bet: {maxBet} 🪙\n_The house always wins... eventually. But not today. Maybe._",
  titleNexoraBet: "NEXORA • Bet",
  notEnoughCoinsHave: "Not enough coins! You have {coins} 🪙 but tried to bet {amount}.",
  coinFlipEmojiResult: "🎰 *COIN FLIP*\n\n{emoji} Result: *{result}*\n\n✅ You won! The casino hates you.\n🪙 Bet: {amount} → Payout: {payout} (+{value} profit)",
  labelFlipAgain: "🔄 Flip Again",
  labelTryDice: "🎲 Try Dice",
  labelTrySlots: "🎰 Try Slots",
  coinFlipEmojiResult2: "🎰 *COIN FLIP*\n\n{emoji} Result: *{result}*\n\n❌ You lost! The house always wins... eventually.\n🪙 Bet: {amount} → Lost {amount} coins",
  labelTryAgain: "🔄 Try Again",
  labelCheckBalance: "💰 Check Balance",
  labelClaimDaily: "🪙 Claim Daily",
  diceRollResultRoll: "🎲 *DICE ROLL*\n\nResult: *{roll}* (4+ wins)\n\n✅ You won! Lucky number energy.\n🪙 Bet: {amount} → Payout: {payout} (+{value} profit)",
  labelRollAgain: "🔄 Roll Again",
  labelFlipCoin: "🪙 Flip Coin",
  diceRollResultRoll2: "🎲 *DICE ROLL*\n\nResult: *{roll}* (4+ wins)\n\n❌ You lost! Roll low, lose big. Try again?\n🪙 Bet: {amount} → Lost {amount} coins",
  slotMachineResulttextBet: "🎰 *SLOT MACHINE*\n\n{resultText}\n🪙 Bet: {amount} → Payout: {payout} (+{value} profit)",
  labelSpinAgain: "🔄 Spin Again",
  slotMachineResulttextBet2: "🎰 *SLOT MACHINE*\n\n{resultText}\n🪙 Bet: {amount} → Lost {amount} coins",
};

const MIN_BET = 10;
const MAX_BET = 5000;

const SLOT_SYMBOLS = ['🍒', '🍋', '🍊', '🍇', '🔔', '⭐', '💎'];
const SLOT_PAYOUTS = {
  '💎': 10,  // jackpot
  '⭐': 5,
  '🔔': 3,
  '🍇': 2,
  '🍊': 2,
  '🍋': 2,
  '🍒': 2,
};

export default {
  name: 'bet',
  aliases: ['gamble', 'casino'],
  category: 'games',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, db, args, prefix }) => {
    const p = prefix || '.';
    const game = args[0]?.toLowerCase();
    const amount = parseInt(args[1], 10);

    if (!game || !['flip', 'dice', 'slots'].includes(game)) {
      return await m.reply.info(
        fill(TEXT.pickPoisonPrefixBet, { prefix: (p), minBet: (MIN_BET), maxBet: (MAX_BET) }),
        TEXT.titleNexoraBet
      );
    }

    if (!amount || amount < MIN_BET) {
      return await m.reply.error(fill(strings.economy.minBet, { amount: (MIN_BET) }));
    }
    if (amount > MAX_BET) {
      return await m.reply.error(fill(strings.economy.maxBet, { amount: (MAX_BET) }));
    }

    try {
      await withUserLock(m.sender, async () => {
        const userData = db.getUser(m.sender);
        const coins = userData.coins ?? 0;

        if (coins < amount) {
          return await m.reply.error(
            fill(TEXT.notEnoughCoinsHave, { coins: (coins.toLocaleString()), amount: (amount.toLocaleString()) })
          );
        }

        await withReactionStatus(m, async () => {
          // Deduct the bet upfront
          db.setUser(m.sender, { coins: coins - amount });

          if (game === 'flip') {
            const win = Math.random() < 0.5;
            const result = win ? 'Heads' : 'Tails';
            const emoji = win ? '🪙' : '🪙';

            if (win) {
              const payout = amount * 2;
              db.setUser(m.sender, { coins: (coins - amount) + payout });
              await mixedCard(sock, m.from, {
                text: fill(TEXT.coinFlipEmojiResult, { emoji, result, amount, payout, value: (payout - amount) }),
                footer: TEXT.titleNexoraBet,
              }, [
                { kind: 'action', label: TEXT.labelFlipAgain, cmd: `${p}bet flip ${amount}` },
                { kind: 'action', label: TEXT.labelTryDice,   cmd: `${p}bet dice ${amount}` },
                { kind: 'action', label: TEXT.labelTrySlots,  cmd: `${p}bet slots ${amount}` },
              ], { quoted: m });
            } else {
              await mixedCard(sock, m.from, {
                text: fill(TEXT.coinFlipEmojiResult2, { emoji, result, amount }),
                footer: TEXT.titleNexoraBet,
              }, [
                { kind: 'action', label: TEXT.labelTryAgain,  cmd: `${p}bet flip ${amount}` },
                { kind: 'action', label: TEXT.labelCheckBalance, cmd: `${p}balance` },
                { kind: 'action', label: TEXT.labelClaimDaily,   cmd: `${p}daily` },
              ], { quoted: m });
            }
          }

          else if (game === 'dice') {
            const roll = Math.floor(Math.random() * 6) + 1;
            const win = roll >= 4;

            if (win) {
              const payout = Math.floor(amount * 1.5);
              db.setUser(m.sender, { coins: (coins - amount) + payout });
              await mixedCard(sock, m.from, {
                text: fill(TEXT.diceRollResultRoll, { roll, amount, payout, value: (payout - amount) }),
                footer: TEXT.titleNexoraBet,
              }, [
                { kind: 'action', label: TEXT.labelRollAgain, cmd: `${p}bet dice ${amount}` },
                { kind: 'action', label: TEXT.labelFlipCoin,  cmd: `${p}bet flip ${amount}` },
                { kind: 'action', label: TEXT.labelTrySlots, cmd: `${p}bet slots ${amount}` },
              ], { quoted: m });
            } else {
              await mixedCard(sock, m.from, {
                text: fill(TEXT.diceRollResultRoll2, { roll, amount }),
                footer: TEXT.titleNexoraBet,
              }, [
                { kind: 'action', label: TEXT.labelTryAgain,      cmd: `${p}bet dice ${amount}` },
                { kind: 'action', label: TEXT.labelCheckBalance, cmd: `${p}balance` },
                { kind: 'action', label: TEXT.labelClaimDaily,   cmd: `${p}daily` },
              ], { quoted: m });
            }
          }

          else if (game === 'slots') {
            const spin = [
              SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)],
              SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)],
              SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)],
            ];

            const allMatch = spin[0] === spin[1] && spin[1] === spin[2];
            const twoMatch = spin[0] === spin[1] || spin[1] === spin[2] || spin[0] === spin[2];

            let payout = 0;
            let resultText = '';

            if (allMatch) {
              const multiplier = SLOT_PAYOUTS[spin[0]] || 3;
              payout = amount * multiplier;
              resultText = `🎉 *JACKPOT!* All three match!\n${spin.join(' | ')}\n\n✅ You won ${multiplier}x! The slots gods favor you today.`;
            } else if (twoMatch) {
              payout = Math.floor(amount * 1.2);
              resultText = `🎰 Two match — small win!\n${spin.join(' | ')}\n\n✅ You won 1.2x!`;
            } else {
              resultText = `🎰 No match. So close yet so far.\n${spin.join(' | ')}\n\n❌ You lost!`;
            }

            if (payout > 0) {
              db.setUser(m.sender, { coins: (coins - amount) + payout });
              await mixedCard(sock, m.from, {
                text: fill(TEXT.slotMachineResulttextBet, { resultText, amount, payout, value: (payout - amount) }),
                footer: TEXT.titleNexoraBet,
              }, [
                { kind: 'action', label: TEXT.labelSpinAgain, cmd: `${p}bet slots ${amount}` },
                { kind: 'action', label: TEXT.labelFlipCoin,  cmd: `${p}bet flip ${amount}` },
                { kind: 'action', label: TEXT.labelCheckBalance, cmd: `${p}balance` },
              ], { quoted: m });
            } else {
              await mixedCard(sock, m.from, {
                text: fill(TEXT.slotMachineResulttextBet2, { resultText, amount }),
                footer: TEXT.titleNexoraBet,
              }, [
                { kind: 'action', label: TEXT.labelSpinAgain,  cmd: `${p}bet slots ${amount}` },
                { kind: 'action', label: TEXT.labelClaimDaily,  cmd: `${p}daily` },
                { kind: 'action', label: TEXT.labelCheckBalance,cmd: `${p}balance` },
              ], { quoted: m });
            }
          }
        });
      });
    } catch (lockErr) {
      return await m.reply.warn(lockErr.message);
    }
  }
};
