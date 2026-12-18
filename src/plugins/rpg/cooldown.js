/**
 * cooldown.js — .cooldown / .cd — show which RPG actions are ready and
 * which are still cooling down.
 * Ported from LUNA MD plugins/rpg-cooldown.js.
 * Differences from the LUNA original:
 *   - `global.db.data.users[m.sender]` -> ctx `db.getUser(m.sender)`;
 *     every timestamp is read with a safe fallback (see DB FIELDS).
 *     action ever done (`lastX > 0`), because a timestamp is always
 * DB FIELDS (missing in NexoraFlex db.js — needed by the central edit):
 *   All are ms timestamps (number, 0 = never done):
 */

import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Show which RPG actions are ready and which are still cooling down.",
  cooldownLines: "*—「 Cooldown 」—*\n\n{lines}",
  labelReadyNeverDone: "*{label}:* ✅ Ready (never done)",
  labelLastDoneAgo: "*{label}:* 🕓 last done {ago} ago",
};

const num = (u, k, d = 0) => (typeof u[k] === 'number' && Number.isFinite(u[k]) ? u[k] : d);

function clockString(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '0s';
  const d = Math.floor(ms / 86400000);
  const h = Math.floor(ms / 3600000) % 24;
  const m = Math.floor(ms / 60000) % 60;
  const s = Math.floor(ms / 1000) % 60;
  return [d > 0 ? `${d}d ` : '', `${h}h `, `${m}m `, `${s}s`].join('').trim();
}

// [label, user field, cooldown ms or null when unknown]
const ACTIONS = [
  ['Hunt', 'lasthunt', 20 * 60 * 1000],
  ['Chop wood', 'lastnebang', 3 * 60 * 60 * 1000],
  ['Scavenge', 'lastmulung', 30 * 60 * 1000],
  ['Adventure', 'lastadventure', 60 * 60 * 1000],
  ['Work', 'lastnguli', 24 * 60 * 60 * 1000],
  ['Fishing', 'lastfishing', null],
  ['Duel', 'lastduel', null],
  ['War', 'lastwar', null],
  ['Dungeon', 'lastdungeon', null],
  ['Mining', 'lastmining', null],
  ['Aid Drop', 'lastbansos', null],
  ['Claim', 'lastclaim', null],
  ['Weekly', 'lastweekly', null],
  ['Monthly', 'lastmonthly', null],
];

export default {
  name: 'cooldown',
  aliases: ['cd'],
  category: 'rpg',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, db }) => {
    const user = db.getUser(m.sender);
    const now = Date.now();

    const lines = ACTIONS.map(([label, field, cd]) => {
      const last = num(user, field);
      if (!last) return fill(TEXT.labelReadyNeverDone, { label });
      if (cd) {
        const remaining = cd - (now - last);
        return remaining > 0
          ? `*${label}:* ⏳ ${clockString(remaining)} left`
          : `*${label}:* ✅ Ready`;
      }
      const ago = clockString(now - last);
      return fill(TEXT.labelLastDoneAgo, { label, ago });
    });

    await m.reply(fill(TEXT.cooldownLines, { lines: (lines.join('\n')) }));
  },
};
