/**
 * @file src/plugins/rpg/inventory.js
 * .inv / .inventory — show your RPG bag and action cooldowns.
 */

import { getInventory, cooldownInfo, RESOURCE_PRICES, RESOURCE_EMOJI } from '../../economy/rpg.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Shows your RPG resources, their sale value and action cooldowns. Usage: .inv",
  yourBagEmptyEarn: "🎒 *Your bag is empty*\n\nEarn resources with:\n🏹 `{prefix}hunt` · ⛏️ `{prefix}mine` · 🎣 `{prefix}fish`\n\nThen sell them with `{prefix}sell <item>` for coins.",
  titleNexoraInventory: "NEXORA • Inventory",
  yourBagLinesBag: "🎒 *Your bag*\n\n{lines}\n\n💰 *Bag value:* {total} 🪙\n_Sell everything with `{prefix}sell all`_\n\n⏳ *Cooldowns:* 🏹 {hunt} · ⛏️ {mine} · 🎣 {fish}",
  kKVWorth: "{k} *{k2}*: {v} (worth {value} 🪙)",
};

export default {
  name: 'inventory',
  aliases: ['inv', 'bag'],
  category: 'rpg',
  description: TEXT.description,
  cooldown: 4000,
  execute: async ({ m, prefix }) => {
    const p = prefix || '.';
    const { entries, isEmpty } = getInventory(m.sender);
    const cd = cooldownInfo(m.sender);

    if (isEmpty) {
      return await m.reply.info(
        fill(TEXT.yourBagEmptyEarn, { prefix: (p) }),
        TEXT.titleNexoraInventory);
    }

    let total = 0;
    const lines = entries.map(([k, v]) => {
      const value = v * (RESOURCE_PRICES[k] ?? 0);
      total += value;
      return fill(TEXT.kKVWorth, { k: (RESOURCE_EMOJI[k] ?? '📦'), k2: (k), v: (v.toLocaleString()), value: (value.toLocaleString()) });
    });

    await m.reply.info(
      fill(TEXT.yourBagLinesBag, { lines: (lines.join('\n')), total: (total.toLocaleString()), prefix: (p), hunt: (cd.hunt), mine: (cd.mine), fish: (cd.fish) }),
      TEXT.titleNexoraInventory);
  },
};
