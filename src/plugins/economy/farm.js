/**
 * farm.js — NEXORA Farm: the OURIN DELUXE garden game, NEXORA-styled.
 *
 * Ported from OURIN DELUXE V3.4.1 (plugins/rpg/garden.js + berladang.js):
 */
import { resolveDisplayIdentity } from '../../lib/identity.js';
import capabilities from '../../core/capabilities.js';
import { baileysBridge } from '../../core/baileysBridge.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { grantXp, rankBadge, xpToLevel } from '../../economy/leveling.js';
import { withUserLock } from '../../economy/leveling.js';
import {
  sendUnifiedRich, productItemCard, markdownText, extWidget,
  followUpPills, singleSection, hScrollSection,
} from '../../lib/vipRichKit.js';
import {
  FARM_CROPS, getFarm, plotCapacity, plotStatus, plantSeed,
  harvestPlots, sellCrops, upgradeCost, formatGrowTime,
} from '../../lib/farm.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "🌾 Grow crops, harvest and sell them for coins. Usage: .farm [status/buy/plant/harvest/sell/market/upgrade]",
  nexoraFarmFarmerBadge: "🌾 *NEXORA FARM* — Farmer {badge}\n\n🌱 *Plots* ({count}/{capacity})\n{plotsTxt}\n\n🎒 *Seeds:* {seedsTxt}\n🧺 *Silo:* {siloTxt}\n\n🛒 `{prefix}farm buy <crop>` · `{prefix}farm plant <crop>` · `{prefix}farm harvest` · `{prefix}farm sell all` · `{prefix}farm market`",
  farmMarketLines: "🌾 *FARM MARKET*\n\n{lines}",
  unknownCropSeePrefix: "Unknown crop. See `{prefix}farm market` for the catalog.",
  boughtQtyNameSeed: "🛒 Bought *{qty}× {name} seed{plural}* for *{cost}c*.\nPlant now: `{prefix}farm plant {cropKey}` 🌱",
  plantedNamePlotCount: "🌱 Planted *{name}* in plot {count}.\nReady in *{time}* — check with `{prefix}farm`.",
  nothingReadyYetNext: "Nothing ready yet — next harvest: *{name}* in ⏳ {time}.",
  nothingPlantedPrefixFarm: "Nothing planted. `{prefix}farm buy carrot` → `{prefix}farm plant carrot` 🌱",
  harvestCollectedLinesTotalxp: "🚜 *HARVEST COLLECTED!*\n\n{lines}\n\n📈 *+{totalXp} XP*\nSell it all: `{prefix}farm sell all` 💰",
  yourSiloEmptyHarvest: "Your silo is empty — harvest something first (`{prefix}farm harvest`).",
  noKeySiloCheck: "No {key} in your silo. Check `{prefix}farm`.",
  soldLinesTotalCoins: "💰 *SOLD!*\n\n{lines}\n\n🪙 *+{total} coins*\n\nKeep the cycle going: `{prefix}farm buy <crop>` 🌱",
  yourFarmFullyExpanded: "Your farm is fully expanded — 9/9 plots. 🏆",
  nextPlotCostsCost: "Next plot costs *{cost}c* — you have {value}c.",
  farmExpandedValuePlots: "🏗️ Farm expanded! *{value}/9 plots* now.\nCost: *{cost}c* — plant something new: `{prefix}farm plant <crop>` 🌱",
  usagePrefixFarmStatus: "Usage: `{prefix}farm [status|market|buy|plant|harvest|sell|upgrade]`\nExample: `{prefix}farm buy carrot`, `{prefix}farm harvest`",
  titleNexoraFarm: "NEXORA FARM",
  titleNexoraFarmBadge: "🌾 NEXORA Farm • {badge}",
  titleFarmActions: "⚡ Farm Actions",
  labelHarvest: "Harvest",
  labelMarket: "Market",
  labelSellAll: "Sell all",
  titleNexoraFarmMarket: "🌾 NEXORA Farm Market",
  footerBuyPrefixFarmBuy: "Buy: {prefix}farm buy <key> [qty] • Sell: {prefix}farm sell <key>",
  titleHarvestCollected: "🚜 Harvest Collected!",
  footerTotalxpXpSellPrefix: "📈 +{totalXp} XP • sell with {prefix}farm sell all",
  headerCrop: "Crop",
  headerYield: "Yield",
  labelGrowTime: "Grow Time",
  labelSeed: "Seed",
  labelSells: "Sells For",
  labelKey: "Key",
  couldNotPlant: "Could not plant.",
};

export default {
  name: 'farm',
  aliases: ['garden'],
  category: 'economy',
  description: TEXT.description,
  cooldown: 5000,

  execute: async ({ m, sock, db, args, prefix }) => {
    const p = prefix || '.';
    const action = args[0]?.toLowerCase();
    const cropKey = args[1]?.toLowerCase();

    await withReactionStatus(m, async () => {
      const user = db.getUser(m.sender);
      const farm = getFarm(user);

      if (!action || action === 'status') {
        const plots = plotStatus(farm);
        const level = xpToLevel(user.xp ?? 0);
        const badge = rankBadge(level);
        const coins = user.coins ?? 0;
        const capacity = plotCapacity(farm);
        const seedKeys = Object.keys(farm.seeds);
        const cropKeys = Object.keys(farm.crops);

        const plotsTxt = plots.length === 0
          ? `_Empty farm — ${capacity} plots ready. Buy seeds:_ \`${p}farm buy carrot\` _then_ \`${p}farm plant carrot\``
          : plots.map(pl =>
              `📍 Plot ${pl.index + 1}: *${pl.name}* — ${pl.ready ? '✨ *READY TO HARVEST!*' : `⏳ ${formatGrowTime(pl.remaining)}`}`
            ).join('\n');

        const seedsTxt = seedKeys.length
          ? seedKeys.map(k => `${FARM_CROPS[k].name} ×${farm.seeds[k]}`).join(' · ')
          : '_no seeds — visit the market_';
        const siloTxt = cropKeys.length
          ? cropKeys.map(k => `${FARM_CROPS[k].name} ×${farm.crops[k]}`).join(' · ')
          : '_empty silo — harvest first_';

        if (capabilities.richResponse) {
          try {
            const farmOwnerPhone = (await resolveDisplayIdentity(sock, m.sender, m.from)).number;
            return await sendUnifiedRich(sock, m.from, {
              disclaimer: 'NEXORA Farm',
              submessages: [{ messageType: 2, messageText: `🌾 NEXORA Farm — Farmer ${badge}` }],
              sections: [
                singleSection(productItemCard({
                  title: fill(TEXT.titleNexoraFarmBadge, { badge }),
                  brand: 'NEXORA',
                  price: `${coins.toLocaleString()} coins`,
                  productUrl: farmOwnerPhone ? `https://wa.me/${farmOwnerPhone}` : 'https://github.com/boyde1317-byte',
                  imageUrl: 'https://res.cloudinary.com/di2a9lenz/image/upload/v1786909227/omegatech_ai_media/upload-1786909226872.jpg',
                })),
                singleSection(markdownText(
                  `🌱 *Plots* (${plots.length}/${capacity})\n\n${plotsTxt}\n\n` +
                  `🎒 *Seeds:* ${seedsTxt}\n🧺 *Silo:* ${siloTxt}`
                )),
                hScrollSection([
                  extWidget({
                    title: TEXT.titleFarmActions,
                    ctas: [
                      { label: TEXT.labelHarvest, toast: `.farm harvest`, toolCallId: '00' },
                      { label: TEXT.labelMarket, toast: `.farm market`, toolCallId: '01' },
                      { label: TEXT.labelSellAll, toast: `.farm sell all`, toolCallId: '02' },
                    ],
                  }),
                  ...followUpPills(['F', 'A', 'R', 'M']),
                  ...['carrot', 'strawberry', 'pumpkin'].map(k =>
                    productItemCard({
                      title: FARM_CROPS[k].name,
                      brand: 'Seed',
                      price: `${FARM_CROPS[k].seedPrice}c`,
                      salePrice: `${formatGrowTime(FARM_CROPS[k].growMs)} grow`,
                    })),
                ]),
                singleSection(markdownText(
                  `🛒 *Get started:*\n\`${p}farm buy carrot\` → \`${p}farm plant carrot\` → \`${p}farm harvest\` → \`${p}farm sell all\`\n\n` +
                  `_Full catalog:_ \`${p}farm market\` · _More plots:_ \`${p}farm upgrade\``
                )),
              ],
              quoted: m,
            });
          } catch (err) {
            console.warn('[farm] VIP envelope failed, text fallback:', err.message);
          }
        }

        return await m.reply(
          fill(TEXT.nexoraFarmFarmerBadge, { badge, count: (plots.length), capacity, plotsTxt, seedsTxt, siloTxt, prefix: (p) })
        );
      }

      if (action === 'market') {
        const rows = Object.entries(FARM_CROPS).map(([key, c]) =>
          [c.name, formatGrowTime(c.growMs), `${c.seedPrice}c`, `${c.sellPrice}c`, key]);
        const headers = [TEXT.headerCrop, TEXT.labelGrowTime, TEXT.labelSeed, TEXT.labelSells, TEXT.labelKey];

        if (capabilities.richResponse) {
          try {
            return await baileysBridge.sendRichTable(sock, m.from, {
              title: TEXT.titleNexoraFarmMarket,
              headers,
              rows,
              footer: fill(TEXT.footerBuyPrefixFarmBuy, { prefix: (p) }),
            }, { quoted: m });
          } catch (err) {
            console.warn('[farm] market table failed, text fallback:', err.message);
          }
        }
        return await m.reply(
          fill(TEXT.farmMarketLines, { lines: (rows.map(r => `${r[0]} — grow ${r[1]} · seed ${r[2]} · sells ${r[3]} _(key: ${r[4]})_`).join('\n')) })
        );
      }

      return await withUserLock(m.sender, async () => {
        const fresh = db.getUser(m.sender);
        const f = getFarm(fresh);

        // Buy seeds with coins
        if (action === 'buy') {
          const crop = FARM_CROPS[cropKey];
          if (!crop) {
            return await m.reply.error(fill(TEXT.unknownCropSeePrefix, { prefix: (p) }));
          }
          const qty = Math.max(1, parseInt(args[2], 10) || 1);
          const cost = crop.seedPrice * qty;
          if ((fresh.coins ?? 0) < cost) {
            return await m.reply.warn(
              fill(strings.economy.notEnoughCoins, { amount: (cost) })
            );
          }
          fresh.coins = (fresh.coins ?? 0) - cost;
          f.seeds[cropKey] = (f.seeds[cropKey] || 0) + qty;
          db.save();
          return await m.reply(
            fill(TEXT.boughtQtyNameSeed, { qty, name: (crop.name), plural: (qty > 1 ? 's' : ''), cost, prefix: (p), cropKey })
          );
        }

        // Plant a seed
        if (action === 'plant') {
          const result = plantSeed(f, cropKey);
          if (!result.ok) {
            const msg = {
              'unknown-crop': `Unknown crop. See \`${p}farm market\`.`,
              'no-seed': `You have no ${FARM_CROPS[cropKey]?.name ?? cropKey} seeds — buy some: \`${p}farm buy ${cropKey}\`.`,
              'plots-full': `All plots are in use (${f.plots.length}/${plotCapacity(f)}). Harvest first or \`${p}farm upgrade\`.`,
            }[result.reason] || TEXT.couldNotPlant;
            return await m.reply.warn(msg);
          }
          db.save();
          return await m.reply(
            fill(TEXT.plantedNamePlotCount, { name: (result.crop.name), count: (f.plots.length), time: (formatGrowTime(result.crop.growMs)), prefix: (p) })
          );
        }

        // Harvest ready plots
        if (action === 'harvest') {
          const { harvested, xp } = harvestPlots(f);
          if (harvested.length === 0) {
            const next = plotStatus(f).filter(pl => !pl.ready).sort((a, b) => a.remaining - b.remaining)[0];
            return await m.reply.warn(
              next ? fill(TEXT.nothingReadyYetNext, { name: (next.name), time: (formatGrowTime(next.remaining)) }) : fill(TEXT.nothingPlantedPrefixFarm, { prefix: (p) })
            );
          }
          grantXp(db, m.sender, { xp });
          db.save();
          const lines = harvested.map(h => `• ${h.name} ×${h.qty}`).join('\n');
          const totalXp = xp;

          if (capabilities.richResponse) {
            try {
              return await baileysBridge.sendRichTable(sock, m.from, {
                title: TEXT.titleHarvestCollected,
                headers: [TEXT.headerCrop, TEXT.headerYield],
                rows: harvested.map(h => [h.name, `×${h.qty}`]),
                footer: fill(TEXT.footerTotalxpXpSellPrefix, { totalXp, prefix: (p) }),
              }, { quoted: m });
            } catch (err) {
              console.warn('[farm] harvest table failed, text fallback:', err.message);
            }
          }
          return await m.reply(
            fill(TEXT.harvestCollectedLinesTotalxp, { lines, totalXp, prefix: (p) })
          );
        }

        // Sell crops for coins
        if (action === 'sell') {
          const key = cropKey || 'all';
          const { ok, items, total } = sellCrops(f, key);
          if (!ok) {
            return await m.reply.warn(
              key === 'all' ? fill(TEXT.yourSiloEmptyHarvest, { prefix: (p) }) : fill(TEXT.noKeySiloCheck, { key, prefix: (p) })
            );
          }
          grantXp(db, m.sender, { coins: total, xp: Math.floor(total / 10) });
          db.save();
          const lines = items.map(i => `• ${i.name} ×${i.qty} → *+${i.coins}c*`).join('\n');
          return await m.reply(
            fill(TEXT.soldLinesTotalCoins, { lines, total: (total.toLocaleString()), prefix: (p) })
          );
        }

        // Upgrade plot capacity
        if (action === 'upgrade') {
          if (plotCapacity(f) >= 9) {
            return await m.reply.warn(TEXT.yourFarmFullyExpanded);
          }
          const cost = upgradeCost(f);
          if ((fresh.coins ?? 0) < cost) {
            return await m.reply.warn(fill(TEXT.nextPlotCostsCost, { cost, value: ((fresh.coins ?? 0).toLocaleString()) }));
          }
          fresh.coins = (fresh.coins ?? 0) - cost;
          f.upgrades = (f.upgrades || 0) + 1;
          db.save();
          return await m.reply(
            fill(TEXT.farmExpandedValuePlots, { value: (plotCapacity(f)), cost, prefix: (p) })
          );
        }

        return await m.reply.info(
          fill(TEXT.usagePrefixFarmStatus, { prefix: (p) }),
          TEXT.titleNexoraFarm
        );
      });
    });
  },
};
