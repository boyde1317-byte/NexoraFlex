/**
 * @file src/plugins/economy/gacha.js
 * .gacha — the pull machine. 300 coins a pull, five rarities, pity at 20.
 */

import { db } from '../../database/db.js';
import { gachaPull, PULL_COST, PITY_THRESHOLD, TIER_EMOJI } from '../../economy/gacha.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Pull the slot machine for coins, gems and XP. {pullCost} coins per pull. Pity guarantees Rare+ every {pityThreshold} pulls.",
  titleNexoraGacha: "NEXORA • Gacha",
  labelPullAgainPullcost: "🎰 Pull Again ({pullCost} 🪙)",
  labelBalance: "💰 Balance",
  gachaPullEmojiTier: "🎰 *GACHA PULL* 🎰\n\n{emoji} *{tier}* {emoji}\n\n{msg}\n\n{effectLine}{value}",
};

export default {
  name: 'gacha',
  // NOTE: `pull` used to live here, which made the alias shadow the
  // canonical `.pull` codebase downloader (aliases are resolved before
  // command names). `.roll` keeps the gacha reachable without the collision.
  aliases: ['wish', 'summon'],
  category: 'economy',
  description: fill(TEXT.description, { pullCost: (PULL_COST), pityThreshold: (PITY_THRESHOLD) }),
  cooldown: 6000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    await withReactionStatus(m, async () => {
      try {
        const result = await gachaPull(m.sender);
        const { tier, reward } = result;
        const emoji = TIER_EMOJI[tier] || '🎰';

        let effectLine;
        if (reward.kind === 'coins') {
          const net = reward.amount - PULL_COST;
          effectLine = net >= 0
            ? `🪙 *+${reward.amount.toLocaleString()} coins* (net ${net >= 0 ? '+' : ''}${net.toLocaleString()} after the ${PULL_COST} cost)`
            : `🪙 ${reward.amount.toLocaleString()} coins back — ${net.toLocaleString()} net. The house nibbles.`;
        } else if (reward.kind === 'xp') {
          effectLine = `✨ *+${reward.amount.toLocaleString()} XP*`;
        } else {
          effectLine = `💎 *+${reward.amount} gem${reward.amount > 1 ? 's' : ''}* added to your bag (\`${p}inv\`)`;
        }

        const isBig = ['Epic', 'Legendary'].includes(tier);
        const text =
          fill(TEXT.gachaPullEmojiTier, { emoji, tier: (tier.toUpperCase()), msg: (reward.msg.replace('{n}', reward.amount.toLocaleString())), effectLine, value: ((result.usedPity
            ? `\n\n🌠 *Pity triggered!* The machine owed you.`
            : `\n\n_Pity: ${result.pityCounter}/${result.pityAt} pulls until a guaranteed Rare+ (Rare+ resets it)_`)) });

        const buttons = [
          { kind: 'action', label: fill(TEXT.labelPullAgainPullcost, { pullCost: (PULL_COST) }), cmd: `${p}gacha` },
          { kind: 'action', label: TEXT.labelBalance, cmd: `${p}balance` },
        ];

        if (isBig) {
          // Big wins deserve the dramatic rich card.
          await mixedCard(sock, m.from, { text, footer: TEXT.titleNexoraGacha }, buttons, { quoted: m });
        } else {
          await m.reply.info(text, TEXT.titleNexoraGacha);
        }
      } catch (err) {
        await m.reply.warn(err.message);
      }
    });
  },
};
