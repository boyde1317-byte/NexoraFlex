/**
 * @file src/plugins/rpg/sell.js
 * .sell — turn RPG resources into coins. Usage: .sell <item|all>
 */

import { sellResources, RESOURCE_PRICES, RESOURCE_EMOJI } from '../../economy/rpg.js';
import { db } from '../../database/db.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Sell RPG resources for coins. Usage: .sell <item> | .sell all",
  usagePrefixSellItem: "Usage: `{prefix}sell <item|all>`\n\nPrices: {value}\n\n`{prefix}sell all` empties the whole bag.",
  titleNexoraSell: "NEXORA • Sell",
  soldLinesCoinsearnedCoins: "💰 *Sold!*\n\n{lines}\n\n💵 *+{coinsEarned} coins*\n🪙 Balance: {coins}",
};

export default {
  name: 'sell',
  category: 'rpg',
  description: TEXT.description,
  cooldown: 4000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const keys = args.map(a => a.toLowerCase()).filter(Boolean);
    if (keys.length === 0) {
      return await m.reply.info(
        fill(TEXT.usagePrefixSellItem, { prefix: (p), value: (Object.entries(RESOURCE_PRICES).map(([k, v]) => `${RESOURCE_EMOJI[k]} ${k} — ${v} 🪙`).join(' · ')) }),
        TEXT.titleNexoraSell);
    }

    try {
      const { lines, coinsEarned } = await sellResources(m.sender, keys);
      const coins = db.getUser(m.sender).coins ?? 0;
      await m.reply.success(
        fill(TEXT.soldLinesCoinsearnedCoins, { lines: (lines.join('\n')), coinsEarned: (coinsEarned.toLocaleString()), coins: (coins.toLocaleString()) }));
    } catch (err) {
      await m.reply.warn(err.message);
    }
  },
};
