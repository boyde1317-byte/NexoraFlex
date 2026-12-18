/**
 * leaderboard2.js — .leaderboard2 [count] — XP / Level / Coins top lists.
 *
 * Ported from LUNA MD plugins/rpg-leaderboard.js. Named leaderboard2
 * because NEXORA MD already ships .leaderboard (src/plugins/economy/
 * Differences from the LUNA original:
 *   - global.db.data.users -> ctx db.data.users; money -> coins, exp -> xp.
 */
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Top users by XP, level and coins. Usage: .leaderboard2 [count, max 10]",
  xpLeaderboardTopLen: "• *XP Leaderboard Top {len}* •\nYou: *{value}* of *{count}*\n\n{value2}\n\n• *Level Leaderboard Top {len}* •\nYou: *{value3}* of *{count2}*\n\n{value4}\n\n• *Coins Leaderboard Top {len}* •\nYou: *{value5}* of *{count3}*\n\n{value6}",
};

export default {
  name: 'leaderboard2',
  aliases: [],
  category: 'economy',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { groupOnly: true },
  execute: async ({ m, db, args }) => {
    const users = Object.entries(db.data?.users ?? {}).map(([jid, value]) => ({ ...value, jid }));
    const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    const sortedXp = [...users].sort((a, b) => num(b.xp) - num(a.xp));
    const sortedLevel = [...users].sort((a, b) => num(b.level) - num(a.level));
    const sortedCoins = [...users].sort((a, b) => num(b.coins) - num(a.coins));

    const len = args[0] && args[0].length > 0 ? Math.min(10, Math.max(parseInt(args[0], 10) || 10, 1)) : Math.min(10, sortedXp.length);
    const rankOf = (list) => list.findIndex((u) => u.jid === m.sender) + 1;
    const lines = (list, fmt) => list.slice(0, len).map((u, i) => `${i + 1}. @${u.jid.split('@')[0]} ${fmt(u)}`).join('\n');

    const text = fill(TEXT.xpLeaderboardTopLen, { len, value: (rankOf(sortedXp)), count: (sortedXp.length), value2: (lines(sortedXp, (u) => `*${num(u.xp)} XP*`)), value3: (rankOf(sortedLevel)), count2: (sortedLevel.length), value4: (lines(sortedLevel, (u) => `*Level ${num(u.level)}*`)), value5: (rankOf(sortedCoins)), count3: (sortedCoins.length), value6: (lines(sortedCoins, (u) => `*${num(u.coins)} Coins*`)) }).trim();

    const mentions = [...new Set([
      ...sortedXp.slice(0, len), ...sortedLevel.slice(0, len), ...sortedCoins.slice(0, len),
    ].map((u) => u.jid))];
    await m.reply(text, { mentions });
  },
};
