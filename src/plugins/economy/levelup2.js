/**
 * levelup2.js — .levelup2 — check your level and XP progress.
 *
 * Ported from LUNA MD plugins/xp-levelup.js. The original ran pending
 * Note: the house already shows level progress in economy/rank.js and
 */
import { getLevelProgress, progressBar, rankBadge } from '../../economy/leveling.js';
import { getDisplayName } from '../../lib/displayName.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Check your level and XP progress towards the next level.",
  nameLevelLevelBadge: "🎮 *{name}* — Level {level} {badge}",
  xpXpintolevelValueInto: "XP: {xpIntoLevel} / {value} into this level",
  youNeedXptonextlevelMore: "You need {xpToNextLevel} more XP to reach Level {value}!",
  levelsGoUpAutomatically: "_Levels go up automatically as you chat — no need to claim._",
};

export default {
  name: 'levelup2',
  aliases: [],
  category: 'economy',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, db }) => {
    const user = db.getUser(m.sender);
    const name = await getDisplayName(sock, m.sender);
    const level = user.level ?? 0;
    const xp = user.xp ?? 0;
    const progress = getLevelProgress(xp);
    const badge = rankBadge(level);
    const bar = progressBar(progress.xpIntoLevel, progress.nextLevelXp - progress.currentLevelXp, 10);

    await m.reply(
      [
        fill(TEXT.nameLevelLevelBadge, { name, level, badge }),
        `${bar}`,
        fill(TEXT.xpXpintolevelValueInto, { xpIntoLevel: (progress.xpIntoLevel.toLocaleString()), value: ((progress.nextLevelXp - progress.currentLevelXp).toLocaleString()) }),
        fill(TEXT.youNeedXptonextlevelMore, { xpToNextLevel: (progress.xpToNextLevel.toLocaleString()), value: (level + 1) }),
        '',
        TEXT.levelsGoUpAutomatically,
      ].join('\n')
    );
  },
};
