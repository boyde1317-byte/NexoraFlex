/**
 * @file src/plugins/economy/slots.js
 * .slots [bet] — 3-reel slot machine. Weighted symbols, jackpot on 7️⃣7️⃣7️⃣,
 * streak-free one-button replay. House edge lives in the weight table.
 */

import { db } from '../../database/db.js';
import { withUserLock } from '../../economy/leveling.js';
import { commitAction } from '../../economy/actions.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Spin the 3 reels. 7️⃣7️⃣7️⃣ pays x25! Pair pays too. Min bet 10.",
  youStillJailCool: "🚔 You're still in jail. Cool your heels a bit.",
  titleSlots: "SLOTS",
  notEnoughCoinsHave: "Not enough coins. You have {value}.",
  reelstrVerdictValueNet: "{reelStr}\n\n{verdict}\n🪙 {value}{net} coins (now {totalValue}){value2}",
  slotsErrorError: "Slots error: {error}",
  footerSpinAgainPrefixSlots: "Spin again: {prefix}slots {amount}",
  labelSpinAgain: "Spin again",
  labelBalance: "Balance",
  labelQuests: "Quests",
  slotsJackpot: "🎰 SLOTS — JACKPOT!!! 🎉",
  slotsWin: "🎰 SLOTS — WIN",
  slots: "🎰 SLOTS",
  labelReels: "Reels",
  labelResult: "Result",
  labelBet: "Bet",
  labelAmount: "🪙 {amount}",
  labelPayout: "Payout",
  labelValueNetNowTotalvalue: "{value}{net} (now {totalValue})",
  levelUp: "Level up",
  levelLevel: "🎉 Level {level}!",
};

const MIN_BET = 10;
const MAX_BET = 50000;

// symbol → [weight, payout multiplier when TRIPLED, payout for a PAIR]
const SYMBOLS = {
  '🍒': { weight: 30, triple: 3,  pair: 1 },
  '🔔': { weight: 22, triple: 4,  pair: 1 },
  '🍀': { weight: 16, triple: 6,  pair: 2 },
  '💡': { weight: 12, triple: 8,  pair: 2 },
  '💎': { weight: 8,  triple: 12, pair: 3 },
  '7️⃣': { weight: 4,  triple: 25, pair: 4 },
};
const TOTAL_WEIGHT = Object.values(SYMBOLS).reduce((a, s) => a + s.weight, 0);

function spinReel() {
  let roll = Math.random() * TOTAL_WEIGHT;
  for (const [sym, s] of Object.entries(SYMBOLS)) {
    roll -= s.weight;
    if (roll <= 0) return sym;
  }
  return '🍒';
}

function evaluate(reels) {
  const [a, b, c] = reels;
  if (a === b && b === c) {
    return { multiplier: SYMBOLS[a].triple, kind: a === '7️⃣' ? 'JACKPOT' : 'TRIPLE' };
  }
  // best paying pair (any two matching)
  if (a === b || b === c || a === c) {
    const sym = (a === b || a === c) ? a : b;
    return { multiplier: SYMBOLS[sym].pair, kind: 'PAIR' };
  }
  return { multiplier: 0, kind: 'BUST' };
}

export default {
  name: 'slots',
  aliases: ['slot', 'reels'],
  category: 'economy',
  description: TEXT.description,
  cooldown: 4000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    await withReactionStatus(m, async () => {
      try {
        await withUserLock(m.sender, async () => {
          const u = db.getUser(m.sender);

          if (u.jailUntil && Date.now() < u.jailUntil) {
            return await m.reply.warn(TEXT.youStillJailCool, TEXT.titleSlots);
          }

          const bet = Math.floor(Number(m.args?.[0]));
          const amount = Number.isFinite(bet) && bet > 0 ? bet : 50;
          if (amount < MIN_BET) return await m.reply.warn(fill(strings.economy.minBet, { amount: (MIN_BET) }), TEXT.titleSlots);
          if (amount > MAX_BET) return await m.reply.warn(fill(strings.economy.maxBet, { amount: (MAX_BET.toLocaleString()) }), TEXT.titleSlots);
          if ((u.coins ?? 0) < amount) {
            return await m.reply.warn(fill(TEXT.notEnoughCoinsHave, { value: ((u.coins ?? 0).toLocaleString()) }), TEXT.titleSlots);
          }

          const reels = [spinReel(), spinReel(), spinReel()];
          const { multiplier, kind } = evaluate(reels);
          const payout = Math.floor(amount * multiplier);
          const net = payout - amount;

          const stats = {
            slotsSpins: (u.stats?.slotsSpins ?? 0) + 1,
            slotsWins: (u.stats?.slotsWins ?? 0) + (net > 0 ? 1 : 0),
            biggestSlotsWin: Math.max(u.stats?.biggestSlotsWin ?? 0, net),
            slotsJackpot: (u.stats?.slotsJackpot ?? 0) + (kind === 'JACKPOT' ? 1 : 0),
          };

          const { result, lines } = commitAction(m.sender, {
            coinsDelta: net,
            xp: net > 0 ? Math.min(net, 50) : 0,
            stats,
            quest: 'slotWins',
            questN: net > 0 ? 1 : 0,
          });

          const reelStr = `  ${reels.join('  ┃  ')}  `;
          const title = kind === 'JACKPOT' ? TEXT.slotsJackpot : net > 0 ? TEXT.slotsWin : TEXT.slots;
          const verdict =
            kind === 'JACKPOT' ? '7️⃣ TRIPLE SEVENS — x25 PAYOUT 🤑' :
            kind === 'TRIPLE' ? `${reels[0]}×3 — x${multiplier}!` :
            kind === 'PAIR' ? `Pair of ${reels.find(r => reels.filter(x => x === r).length === 2) || '…'} — x${multiplier}` :
            'No match. The house smiles.';

          const rows = [
            [TEXT.labelReels, reelStr],
            [TEXT.labelResult, verdict],
            [TEXT.labelBet, fill(TEXT.labelAmount, { amount: (amount.toLocaleString()) })],
            [TEXT.labelPayout, fill(TEXT.labelValueNetNowTotalvalue, { value: (net >= 0 ? '+' : ''), net: (net.toLocaleString()), totalValue: ((result.after.coins ?? 0).toLocaleString()) })],
          ];
          if (result.leveledUp) rows.push([TEXT.levelUp, fill(TEXT.levelLevel, { level: (result.after.level) })]);

          try {
            await richTableCard(sock, m.from, {
              title,
              headers: ['', ''],
              rows: rows.map(r => [r[0], r[1]]),
              footer: lines.length ? lines.join('\n') : fill(TEXT.footerSpinAgainPrefixSlots, { prefix: (p), amount }),
              buttons: [
                { label: TEXT.labelSpinAgain, cmd: `${p}slots ${amount}` },
                { label: TEXT.labelBalance, cmd: `${p}balance` },
                { label: TEXT.labelQuests, cmd: `${p}quests` },
              ],
            }, { quoted: m });
          } catch (_) {
            await m.reply(fill(TEXT.reelstrVerdictValueNet, { reelStr, verdict, value: (net >= 0 ? '+' : ''), net: (net.toLocaleString()), totalValue: ((result.after.coins ?? 0).toLocaleString()), value2: (lines.length ? '\n' + lines.join('\n') : '') }));
          }
        });
      } catch (e) {
        if (String(e?.message).includes('transaction')) return await m.reply.warn(String(e.message), TEXT.titleSlots);
        await m.reply.error(fill(TEXT.slotsErrorError, { error: (e.message) }));
      }
    });
  },
};
