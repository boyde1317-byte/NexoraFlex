/**
 * shop.js — Spend coins on perks and customizations (.shop / .buy).
 *
 *  - Custom color theme (changes your menu accent — self-service, no admin needed)
 */
import { withReactionStatus } from '../../lib/cosmetics.js';
import { selectMenu } from '../../lib/interactiveKit.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { grantXp, withUserLock } from '../../economy/leveling.js';
import { themeManager } from '../../ui/themeManager.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Spend your coins on perks. Usage: .shop to browse, .shop buy <id> to purchase.",
  description2: "500 🪙 · Title shown on your profile",
  description3: "1,000 🪙 · Unlock modern/classic/minimal menus",
  description4: "750 🪙 · More custom sticker capacity",
  description5: "300 🪙 · Instant XP boost",
  description6: "1,000 🪙 · Instant XP boost",
  youHavenUnlockedCustom: "You haven't unlocked Custom Theme yet. Purchase it from the shop first: `{prefix}shop buy theme` (1000 🪙).",
  availableThemesValueCurrent: "Available themes: {value}\n\nCurrent theme: *{current}*\n\nUse `{prefix}shop theme <name>` to switch.",
  titleThemePicker: "THEME PICKER",
  unknownThemeThemenameAvailable: "Unknown theme: *{themeName}*. Available: {value}",
  failedSetThemeTry: "Failed to set theme. Please try again.",
  themeSwitchedThemenameType: "🎨 Theme switched to *{themeName}*!\n\nType `{prefix}menu` to see it in action.",
  unknownItemAvailableValue: "Unknown item. Available: {value}\n\nType `{prefix}shop` to see the full list.",
  youAlreadyOwnName: "You already own *{name}*. {value}",
  notEnoughCoinsName: "Not enough coins! *{name}* costs {price} 🪙 — you have {coins}.\n\nClaim your daily reward with `{prefix}daily` to earn more.",
  purchasedNamePriceXpgain: "✅ Purchased *{name}* for {price} 🪙!\n\n+{xpGain} XP added.\n🪙 Coins remaining: {newCoins}",
  purchasedNamePriceUse: "✅ Purchased *{name}* for {price} 🪙!\n\nUse `{prefix}settitle <your title>` to set it on your profile.\n🪙 Coins remaining: {newCoins}",
  purchasedNamePriceCan: "✅ Purchased *{name}* for {price} 🪙!\n\nYou can now switch themes yourself:\n• `{prefix}shop theme modern`\n• `{prefix}shop theme classic`\n• `{prefix}shop theme minimal`\n\n🪙 Coins remaining: {newCoins}",
  purchasedNamePriceSticker: "✅ Purchased *{name}* for {price} 🪙!\n\nSticker capacity: {stickerSlots} → {stickerSlots2}.\n🪙 Coins remaining: {newCoins}",
  titleCoinShop: "🛒 COIN SHOP",
  coinShopBalanceCoins: "🛒 *COIN SHOP*\n\nYour balance: *{coins} 🪙*\n\nTap an item below to buy it:",
  footerPrefixDailyFreeCoins: "{prefix}daily for free coins • {prefix}shop theme <name> after unlocking",
  titlePerks: "Perks",
  titleCustomTitle: "✏️ Custom Title",
  titleCustomTheme: "🎨 Custom Theme",
  titleStickerSlots: "🗂️ +5 Sticker Slots",
  titleXpBoosts: "XP Boosts",
  titleXp: "⚡ 500 XP",
  titleXp2: "🚀 2,000 XP",
  labelPrefixDaily: "🎁 {prefix}daily",
  labelPrefixProfile: "👤 {prefix}profile",
  yourBalanceCoins: "_Your balance: {coins} 🪙_",
  usePrefixShopBuy: "Use `{prefix}shop buy <id>` to purchase.",
};

const SHOP_ITEMS = [
  { id: 'title',    name: 'Custom Title',       price: 500,  desc: 'Set a custom title on your profile' },
  { id: 'theme',    name: 'Custom Theme',        price: 1000, desc: 'Unlock custom menu themes (modern, classic, minimal)' },
  { id: 'xp500',    name: '500 XP Boost',         price: 300,  desc: 'Instantly gain 500 XP' },
  { id: 'xp2000',   name: '2000 XP Boost',        price: 1000, desc: 'Instantly gain 2000 XP' },
  { id: 'stickers', name: '+5 Sticker Slots',     price: 750,  desc: 'Increase custom sticker pack capacity' },
];

const THEMES = ['modern', 'classic', 'minimal'];

export default {
  name: 'shop',
  aliases: ['buy'],
  category: 'economy',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, db, args, prefix }) => {
    const p = prefix || '.';
    const subCmd = args[0]?.toLowerCase();

    if (subCmd === 'theme') {
      const userData = db.getUser(m.sender);
      if (!userData.customTheme) {
        return await m.reply.error(
          fill(TEXT.youHavenUnlockedCustom, { prefix: (p) })
        );
      }

      const themeName = args[1]?.toLowerCase();
      if (!themeName) {
        const current = themeManager.getTheme();
        return await m.reply.info(
          fill(TEXT.availableThemesValueCurrent, { value: (THEMES.map(t => `\`${t}\``).join(', ')), current, prefix: (p) }),
          TEXT.titleThemePicker
        );
      }

      if (!THEMES.includes(themeName)) {
        return await m.reply.error(
          fill(TEXT.unknownThemeThemenameAvailable, { themeName, value: (THEMES.map(t => `\`${t}\``).join(', ')) })
        );
      }

      const updated = themeManager.setTheme(themeName);
      if (!updated) {
        return await m.reply.error(TEXT.failedSetThemeTry);
      }

      return await m.reply.success(
        fill(TEXT.themeSwitchedThemenameType, { themeName: (themeName.toUpperCase()), prefix: (p) })
      );
    }

    if (subCmd === 'buy' || subCmd === 'purchase') {
      const itemId = args[1]?.toLowerCase();
      const item = SHOP_ITEMS.find(i => i.id === itemId);
      if (!item) {
        return await m.reply.error(
          fill(TEXT.unknownItemAvailableValue, { value: (SHOP_ITEMS.map(i => i.id).join(', ')), prefix: (p) })
        );
      }

      // Prevent re-purchasing one-time unlocks
      const existing = db.getUser(m.sender);
      if ((itemId === 'theme' && existing.customTheme) || (itemId === 'title' && existing.customTitle)) {
        return await m.reply.warn(
          fill(TEXT.youAlreadyOwnName, { name: (item.name), value: (itemId === 'theme' ? `Use \`${p}shop theme <name>\` to switch themes.` : `Use \`${p}settitle <title>\` to set your title.`) })
        );
      }

      try {
        await withUserLock(m.sender, async () => {
          const userData = db.getUser(m.sender);
          const coins = userData.coins ?? 0;
          if (coins < item.price) {
            return await m.reply.error(
              fill(TEXT.notEnoughCoinsName, { name: (item.name), price: (item.price), coins: (coins.toLocaleString()), prefix: (p) })
            );
          }

          // Deduct coins and apply the effect
          const newCoins = coins - item.price;
          const updates = { coins: newCoins };

          switch (item.id) {
            case 'xp500':
            case 'xp2000': {
              const xpGain = item.id === 'xp500' ? 500 : 2000;
              grantXp(db, m.sender, { xp: xpGain }, updates);
              return await m.reply.success(
                fill(TEXT.purchasedNamePriceXpgain, { name: (item.name), price: (item.price), xpGain, newCoins: (newCoins.toLocaleString()) })
              );
            }
            case 'title':
              updates.customTitle = true;
              db.setUser(m.sender, updates);
              return await m.reply.success(
                fill(TEXT.purchasedNamePriceUse, { name: (item.name), price: (item.price), prefix: (p), newCoins: (newCoins.toLocaleString()) })
              );
            case 'theme':
              updates.customTheme = true;
              db.setUser(m.sender, updates);
              return await m.reply.success(
                fill(TEXT.purchasedNamePriceCan, { name: (item.name), price: (item.price), prefix: (p), newCoins: (newCoins.toLocaleString()) })
              );
            case 'stickers':
              updates.stickerSlots = (userData.stickerSlots ?? 10) + 5;
              db.setUser(m.sender, updates);
              return await m.reply.success(
                fill(TEXT.purchasedNamePriceSticker, { name: (item.name), price: (item.price), stickerSlots: (userData.stickerSlots ?? 10), stickerSlots2: (updates.stickerSlots), newCoins: (newCoins.toLocaleString()) })
              );
          }
        });
      } catch (lockErr) {
        return await m.reply.warn(lockErr.message);
      }
      return;
    }

    await withReactionStatus(m, async () => {
      const userData = db.getUser(m.sender);
      const coins = userData.coins ?? 0;

      // ── Native picker: tap an item to buy it (pill dispatch runs the
      //    command — same proven flow as the .play/.menulist pickers).
      //    Replaces the old 4-column table card, which read as a cramped
      //    wall of text on device.
      try {
        const sent = await selectMenu(sock, m.from, {
          text:   fill(TEXT.coinShopBalanceCoins, { coins: (coins.toLocaleString()) }),
          footer: fill(TEXT.footerPrefixDailyFreeCoins, { prefix: (p) }),
        }, '🛍️ Shop Items', [
          { title: TEXT.titlePerks, rows: [
            { id: `${p}shop buy title`,    title: TEXT.titleCustomTitle,    description: TEXT.description2 },
            { id: `${p}shop buy theme`,    title: TEXT.titleCustomTheme,    description: TEXT.description3 },
            { id: `${p}shop buy stickers`, title: TEXT.titleStickerSlots, description: TEXT.description4 },
          ]},
          { title: TEXT.titleXpBoosts, rows: [
            { id: `${p}shop buy xp500`,    title: TEXT.titleXp,    description: TEXT.description5 },
            { id: `${p}shop buy xp2000`,   title: TEXT.titleXp2, description: TEXT.description6 },
          ]},
        ], [
          { label: fill(TEXT.labelPrefixDaily, { prefix: (p) }),  cmd: `${p}daily` },
          { label: fill(TEXT.labelPrefixProfile, { prefix: (p) }), cmd: `${p}profile` },
        ], { quoted: m });
        if (sent) return;
      } catch (err) {
        console.warn('[shop] picker failed, plain fallback:', err.message);
      }
      const lines = SHOP_ITEMS.map(i =>
        `• \`${i.id}\` — ${i.name} (${i.price} 🪙)\n  ${i.desc}`
      );
      lines.push('', fill(TEXT.yourBalanceCoins, { coins: (coins.toLocaleString()) }));
      lines.push('', fill(TEXT.usePrefixShopBuy, { prefix: (p) }));
      await m.reply(asciiBuilder.box(TEXT.titleCoinShop, lines), { contextInfo: buildEnrichedContextInfo() });
    });
  }
};
