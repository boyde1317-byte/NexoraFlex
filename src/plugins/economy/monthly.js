/**
 * monthly.js — .monthly — claim the monthly reward (coins + XP).
 *
 * Ported from LUNA MD plugins/rpg-reward.js.
 * Differences from the original:
 *     `claim`, `weekly`); those are NOT ported — NexoraFlex already has
 *   - `global.db.data.users` -> the execute-context `db`.
 *   - DB NOTE: this needs a `lastmonthly` field (default null) on the
 *     user record in src/database/db.js — the staged db.js edit adds it.
 */
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Claim your monthly reward (coins + XP). Premium users get more.",
  youAlreadyClaimedMonthly: "⏳ You already claimed your *monthly* reward.\nWait *{time}* more.",
  monthlyRewardXpXp: "🎁 *Monthly Reward*\n\n+ {xp} XP\n+ {coins} Coins",
  hHoursMinMinutes: "{h} Hours {min} Minutes {s} Seconds",
};

const MONTHLY_COOLDOWN = 2592000000; // 30 days
const FREE_REWARD = { xp: 4999, coins: 50000 };
const PREM_REWARD = { xp: 5999, coins: 100000 };

function formatTime(ms) {
  const h = Math.floor(ms / 3600000);
  const min = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return fill(TEXT.hHoursMinMinutes, { h, min, s });
}

export default {
  name: 'monthly',
  aliases: [],
  category: 'economy',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, db }) => {
    const users = db?.data?.users || {};
    const user = users[m.sender] || (users[m.sender] = { xp: 0, coins: 0, premium: false });
    user.xp = user.xp || 0;
    user.coins = user.coins || 0;

    const now = Date.now();
    const remaining = (user.lastmonthly || 0) + MONTHLY_COOLDOWN - now;
    if (remaining > 0) {
      return m.reply(fill(TEXT.youAlreadyClaimedMonthly, { time: (formatTime(remaining)) }));
    }

    const reward = user.premium ? PREM_REWARD : FREE_REWARD;
    user.xp += reward.xp;
    user.coins += reward.coins;
    user.lastmonthly = now;

    return m.reply(
      fill(TEXT.monthlyRewardXpXp, { xp: (reward.xp), coins: (reward.coins) })
    );
  },
};
