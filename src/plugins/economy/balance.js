/**
 * balance.js — Quick coin & XP check.
 *
 * Lightweight alternative to .profile when you just want the numbers.
 * Profile has full detail + card; balance is the 2-second glance.
 */
import { resolveDisplayIdentity } from '../../lib/identity.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { getLevelProgress, progressBar, rankBadge } from '../../economy/leveling.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Quick check of your coin balance, XP, and level.",
  labelCoinsValue: "🪙 Coins    : {value}",
  labelXpValue: "✨ XP       : {value}",
  labelLevelLevelBadge: "🏅 Level    : {level} ({badge})",
  labelProgressBar: "📊 Progress : {bar}",
  labelNextXptonextlevelXpGo: "   Next     : {xpToNextLevel} XP to go",
  labelValueStreakStreakDay: "{value} Streak    : {streak} day{plural}",
  yourBalance: "YOUR BALANCE",
  balanceValue: "BALANCE — {value}",
};

export default {
  name: 'balance',
  aliases: ['bal', 'wallet', 'coins'],
  category: 'economy',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, db, prefix }) => {
    await withReactionStatus(m, async () => {
      const targetJid = m.quoted?.sender || m.sender;
      const isSelf = targetJid === m.sender;

      const userData = db.getUser(targetJid);
      const progress = getLevelProgress(userData.xp ?? 0);
      const bar = progressBar(progress.xpIntoLevel, progress.nextLevelXp - progress.currentLevelXp);
      const badge = rankBadge(progress.level);

      const lines = [
        fill(TEXT.labelCoinsValue, { value: ((userData.coins ?? 0).toLocaleString()) }),
        fill(TEXT.labelXpValue, { value: ((userData.xp ?? 0).toLocaleString()) }),
        fill(TEXT.labelLevelLevelBadge, { level: (progress.level), badge }),
        fill(TEXT.labelProgressBar, { bar }),
        fill(TEXT.labelNextXptonextlevelXpGo, { xpToNextLevel: (progress.xpToNextLevel.toLocaleString()) }),
        ...(userData.streak ? [fill(TEXT.labelValueStreakStreakDay, { value: (userData.streak >= 7 ? '🔥' : '✨'), streak: (userData.streak), plural: (userData.streak !== 1 ? 's' : '') })] : []),
      ];

      const targetId = await resolveDisplayIdentity(sock, targetJid, m.isGroup ? m.from : null);
      const title = isSelf ? TEXT.yourBalance : fill(TEXT.balanceValue, { value: (targetId.number ? '+' + targetId.number : targetId.label) });
      const text = asciiBuilder.box(title, lines);

      // Single message reply — removed follow-up action card to prevent double messages.
      await m.reply(text, { contextInfo: buildEnrichedContextInfo() });
    });
  }
};
