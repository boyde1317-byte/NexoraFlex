/**
 * daily.js — daily reward claim with streak system.
 *
 * After a successful claim, sends a richResponse table with the reward breakdown
 * + an actionCard with economy follow-up buttons (balance, leaderboard, shop).
 */
import { withReactionStatus, getBrandThumbnail} from '../../lib/cosmetics.js';
import { grantXp, getLevelProgress, progressBar, withUserLock} from '../../economy/leveling.js';
import { richTableCard, actionCardWithAd} from '../../lib/interactiveKit.js';
import { messageFormatter} from '../../ui/messageFormatter.js';
import { asciiBuilder} from '../../ui/asciiBuilder.js';
import { buildEnrichedContextInfo} from '../../lib/enrichContext.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Claim your daily reward. Streak bonuses stack up to 30 days (+10% per day).",
  youAlreadyClaimedToday: "You already claimed today!\n\n⏰ Next claim in *{h}h {min}m*",
  titleDailyReward: "DAILY REWARD",
  alreadyClaimedTodayNext: "Already claimed today!\n\n⏰ Next claim in *{h}h {min}m*",
  titleDailyRewardClaimed: "💰 DAILY REWARD CLAIMED",
  footerStreakStreakDayValue: "Streak: {streak} day{value}",
  labelCheckBalance: "Check Balance",
  labelLeaderboard: "Leaderboard",
  labelCoinShop: "Coin Shop",
  footerSameTimeTomorrowBreak: "Same time tomorrow. Don't break the streak. 🔥",
  headerReward: "Reward",
  headerAmount: "Amount",
  labelCoins: "🪙 Coins",
  labelCoinsTotalcoinsTotal: "+{coins} → {totalCoins} total",
  labelXp: "✨ XP",
  labelXpTotalxpTotal: "+{xp} → {totalXp} total",
  labelStreak: "🔥 Streak",
  labelStreakDayPluralBonus: "{streak} day{plural}{bonus}",
  labelLevel: "🏅 Level",
  labelProgress: "📊 Progress",
  labelLevelUp: "🎉 Level Up!",
  labelYouNowLevelLevel: "You are now Level {level}!",
  labelMaxStreak: "🏆 Max Streak",
  labelAchievementUnlockedKeepUp: "Achievement unlocked! Keep it up!",
  labelCoinsCoinsTotalTotalcoins: "🪙 Coins    : +{coins} → Total {totalCoins}",
  labelXpXpTotalTotalxp: "✨ XP       : +{xp} → Total {totalXp}",
  labelStreakStreakDayPlural: "🔥 Streak   : {streak} day{plural} (+{bonusPct}% bonus)",
  labelLevelLevel: "🏅 Level    : {level}",
  labelProgressBar: "📊 Progress : {bar}",
  labelLevelUpNowLevel: "🎉 *LEVEL UP! You are now Level {level}!*",
  labelMaxStreakKeepUp: "🏆 *MAX STREAK! Keep it up!*",
};

const COOLDOWN_MS  = 24 * 60 * 60 * 1000;
const BASE_COINS   = 100;
const BASE_XP      = 50;
const STREAK_BONUS = 0.10;
const MAX_STREAK   = 30;

export default {
  name: 'daily',
  aliases: ['claim', 'dailyreward', 'checkin'],
  category: 'economy',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, db, prefix }) => {
    const p = prefix || '.';
    await withReactionStatus(m, async () => {
      try {
        await withUserLock(m.sender, async () => {
      const userData  = db.getUser(m.sender);
      const now       = Date.now();
      const lastClaim = userData.lastDaily ?? 0;
      const elapsed   = now - lastClaim;

      if (elapsed < COOLDOWN_MS) {
        const remaining = COOLDOWN_MS - elapsed;
        const h   = Math.floor(remaining / 3600000);
        const min = Math.floor((remaining % 3600000) / 60000);

        // Cooldown — show next-claim info + actionCardWithAd with other economy options
        try {
          const thumbnailUrl = await getBrandThumbnail();
          return await actionCardWithAd(sock, m.from, {
            text:   messageFormatter.warn(fill(TEXT.alreadyClaimedTodayNext, { h, min }), TEXT.titleDailyReward),
            footer: fill(TEXT.footerStreakStreakDayValue, { streak: (userData.streak ?? 0), value: ((userData.streak ?? 0) !== 1 ? 's' : '') }),
          }, [
            { label: TEXT.labelCheckBalance,     cmd: `${p}balance` },
            { label: TEXT.labelLeaderboard,       cmd: `${p}top` },
            { label: TEXT.labelCoinShop,          cmd: `${p}shop` },
          ], {
            title: TEXT.titleDailyReward,
            body:  fill(TEXT.footerStreakStreakDayValue, { streak: (userData.streak ?? 0), value: ((userData.streak ?? 0) !== 1 ? 's' : '') }),
            thumbnailUrl,
            originalImageUrl: thumbnailUrl,
          }, { quoted: m });
        } catch (_) {
          return await m.reply.warn(
            fill(TEXT.youAlreadyClaimedToday, { h, min }), TEXT.titleDailyReward
          );
        }
      }

      // Streak: within 48h → continue, else reset
      const prevStreak = userData.streak ?? 0;
      const streak     = elapsed < COOLDOWN_MS * 2 ? Math.min(prevStreak + 1, MAX_STREAK) : 1;
      const multiplier = 1 + (streak - 1) * STREAK_BONUS;
      const coins      = Math.floor(BASE_COINS * multiplier);
      const xp         = Math.floor(BASE_XP   * multiplier);

      const result = grantXp(db, m.sender, { xp, coins }, { lastDaily: now, streak });
      const { leveledUp, after } = result;
      const progress = getLevelProgress(after.xp);
      const bar = progressBar(progress.xpIntoLevel, progress.nextLevelXp - progress.currentLevelXp);

      const bonusPct = Math.round((multiplier - 1) * 100);

      try {
        await richTableCard(sock, m.from, {
          title:   TEXT.titleDailyRewardClaimed,
          headers: [TEXT.headerReward, TEXT.headerAmount],
          rows: [
            [TEXT.labelCoins,    fill(TEXT.labelCoinsTotalcoinsTotal, { coins, totalCoins: (after.coins.toLocaleString()) })],
            [TEXT.labelXp,       fill(TEXT.labelXpTotalxpTotal, { xp, totalXp: (after.xp.toLocaleString()) })],
            [TEXT.labelStreak,   fill(TEXT.labelStreakDayPluralBonus, { streak, plural: (streak !== 1 ? 's' : ''), bonus: (bonusPct ? ` (+${bonusPct}% bonus)` : '') })],
            [TEXT.labelLevel,    String(after.level)],
            [TEXT.labelProgress, bar],
            ...(leveledUp        ? [[TEXT.labelLevelUp, fill(TEXT.labelYouNowLevelLevel, { level: (after.level) })]]         : []),
            ...(streak===MAX_STREAK ? [[TEXT.labelMaxStreak, TEXT.labelAchievementUnlockedKeepUp]] : []),
          ],
          footer: TEXT.footerSameTimeTomorrowBreak,
        }, { quoted: m });
        return;
      } catch (err) {
        console.warn('[daily] Tier 1 (richTable) failed:', err.message);
      }

      const lines = [
        fill(TEXT.labelCoinsCoinsTotalTotalcoins, { coins, totalCoins: (after.coins.toLocaleString()) }),
        fill(TEXT.labelXpXpTotalTotalxp, { xp, totalXp: (after.xp.toLocaleString()) }),
        fill(TEXT.labelStreakStreakDayPlural, { streak, plural: (streak !== 1 ? 's' : ''), bonusPct }),
        fill(TEXT.labelLevelLevel, { level: (after.level) }),
        fill(TEXT.labelProgressBar, { bar }),
        ...(leveledUp ? ['', fill(TEXT.labelLevelUpNowLevel, { level: (after.level) })] : []),
        ...(streak === MAX_STREAK ? ['', TEXT.labelMaxStreakKeepUp] : []),
      ];
      await m.reply(asciiBuilder.box(TEXT.titleDailyRewardClaimed, lines), { contextInfo: buildEnrichedContextInfo() });
        });
      } catch (lockErr) {
        await m.reply.warn(lockErr.message);
      }
    });
  },
};
