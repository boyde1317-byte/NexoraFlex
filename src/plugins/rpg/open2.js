/**
 * open2.js — .open2 <crate> [count] — open loot crates for rewards.
 *
 * Ported from LUNA MD plugins/rpg-open.js.
 * Differences from the LUNA original:
 *   - `global.db.data.users[m.sender]` -> ctx `db.getUser(m.sender)`;
 *     read with a safe fallback (see DB FIELDS).
 *   - The original relied on two LUNA globals that do not exist in
 *   - NOTE: the "buy more crates" hint points at `.buy <crate>`,
 *     because it tells the user where crates come from, but there is
 * DB FIELDS (missing in NexoraFlex db.js — needed by the central edit):
 */

import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Open loot crates for rewards. Usage: .open2 <crate> [count]",
  useFormatPrefixOpen: "Use the format *{prefix}open2 [crate] [count]*\nExample: *{prefix}open2 common 10*\n\nCrate List:\n{rows}",
  noCratesOnlyHave: "No crates — you only have {value} *{type} Crate*\nType *{prefix}buy {type} {value2}* to buy more.",
  youOpenedCountType: "You opened *{count}* {type} Crate(s) and got\n{ordinary}",
  congratulationsGotValueValue: "Congratulations, you got {value}{value2}{value3}",
  congratulationsGotValueValue2: "Congratulations, you got {value}{value2}{value3}{value4}{value5}",
};

const REWARDS = {
  common: {
    coins: 101, xp: 201, trash: 11,
    potion: [0, 1, 0, 1, 0, 0, 0, 0, 0],
    common: [0, 1, 0, 1, 0, 0, 0, 0, 0, 0],
    uncommon: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  uncommon: {
    coins: 201, xp: 401, trash: 31,
    potion: [0, 1, 0, 0, 0, 0, 0],
    diamond: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    common: [0, 1, 0, 0, 0, 0, 0, 0],
    uncommon: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
    mythic: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    wood: [0, 1, 0, 0, 0, 0],
    rock: [0, 1, 0, 0, 0, 0],
    string: [0, 1, 0, 0, 0, 0],
  },
  mythic: {
    coins: 301, xp: 551, trash: 61,
    potion: [0, 1, 0, 0, 0, 0],
    emerald: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    diamond: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
    gold: [0, 1, 0, 0, 0, 0, 0, 0, 0],
    iron: [0, 1, 0, 0, 0, 0, 0, 0],
    common: [0, 1, 0, 0, 0, 0],
    uncommon: [0, 1, 0, 0, 0, 0, 0, 0],
    mythic: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
    legendary: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    pet: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    wood: [0, 1, 0, 0, 0],
    rock: [0, 1, 0, 0, 0],
    string: [0, 1, 0, 0, 0],
  },
  legendary: {
    coins: 401, xp: 601, trash: 101,
    potion: [0, 1, 0, 0, 0],
    emerald: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
    diamond: [0, 1, 0, 0, 0, 0, 0, 0, 0],
    gold: [0, 1, 0, 0, 0, 0, 0, 0],
    iron: [0, 1, 0, 0, 0, 0, 0],
    common: [0, 1, 0, 0],
    uncommon: [0, 1, 0, 0, 0, 0],
    mythic: [0, 1, 0, 0, 0, 0, 0, 0, 0],
    legendary: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
    pet: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
    wood: [0, 1, 0, 0],
    rock: [0, 1, 0, 0],
    string: [0, 1, 0, 0],
  },
};

const CRATE_EMOJI = { common: '📦', uncommon: '🎁', mythic: '💜', legendary: '👑' };

const num = (u, k, d = 0) => (typeof u[k] === 'number' && Number.isFinite(u[k]) ? u[k] : d);
const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];

function isNumber(n) {
  if (!n) return false;
  const v = parseInt(n, 10);
  return typeof v === 'number' && !Number.isNaN(v);
}

export default {
  name: 'open2',
  category: 'rpg',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, args, prefix, db }) => {
    const p = prefix || '.';
    const user = db.getUser(m.sender);
    const type = (args[0] || '').toLowerCase();
    const count = Math.floor(isNumber(args[1]) ? Math.min(Math.max(parseInt(args[1], 10), 1), Number.MAX_SAFE_INTEGER) : 1);

    if (!(type in REWARDS)) {
      const rows = Object.keys(REWARDS)
        .map((v) => `${CRATE_EMOJI[v] || '📦'} ${v} — you have ${num(user, v)}`)
        .join('\n');
      return m.reply(
        fill(TEXT.useFormatPrefixOpen, { prefix: (p), rows })
      );
    }

    if (num(user, type) < count) {
      return m.reply.warn(
        fill(TEXT.noCratesOnlyHave, { value: (num(user, type)), type, prefix: (p), value2: (count - num(user, type)) })
      );
    }

    const crateReward = {};
    for (let i = 0; i < count; i++) {
      for (const [reward, value] of Object.entries(REWARDS[type])) {
        // Fixed rewards (coins/xp/trash) pay out every crate; array
        // rewards pay out only when the random pick lands on 1.
        const total = Array.isArray(value) ? pickRandom(value) : value;
        if (total) {
          user[reward] = num(user, reward) + total;
          crateReward[reward] = (crateReward[reward] || 0) + total;
        }
      }
    }
    user[type] = num(user, type) - count;
    db.save();

    const ordinary = Object.keys(crateReward)
      .filter((v) => v && crateReward[v] && !/legendary|pet|mythic|diamond|emerald/i.test(v))
      .map((reward) => `*${reward}:* ${crateReward[reward]}`)
      .join('\n');

    await m.reply(fill(TEXT.youOpenedCountType, { count, type, ordinary }));

    const { diamond, mythic, pet, legendary, emerald } = crateReward;
    if (mythic || diamond) {
      await m.reply(
        fill(TEXT.congratulationsGotValueValue, { value: (diamond ? `*${diamond} Diamond*` : ''), value2: (diamond && mythic ? ' and ' : ''), value3: (mythic ? `*${mythic}* Mythic` : '') })
      );
    }
    if (pet || legendary || emerald) {
      await m.reply(
        fill(TEXT.congratulationsGotValueValue2, { value: (pet ? `*${pet}* Pet` : ''), value2: (pet && legendary && emerald ? ', ' : (pet && legendary) || (legendary && emerald) || (emerald && pet) ? ' and ' : ''), value3: (legendary ? `*${legendary}* Legendary` : ''), value4: (pet && legendary && emerald ? ' and ' : ''), value5: (emerald ? `*${emerald}* Emerald` : '') })
      );
    }
  },
};
