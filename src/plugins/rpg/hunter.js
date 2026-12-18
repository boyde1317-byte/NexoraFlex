/**
 * hunter.js — .hunter — hunt a random monster for coins, XP and a
 * ticketcoin. Dying costs a level and 5 swords.
 * Ported from LUNA MD plugins/rpg-hunt.js.
 * NOTE: this is NOT NexoraFlex's `.hunt` (src/plugins/rpg/hunt.js,
 * Differences from the LUNA original:
 *   - `global.db.data.users[m.sender]` -> ctx `db.getUser(m.sender)`;
 *     read with a safe fallback (see DB FIELDS).
 * DB FIELDS (missing in NexoraFlex db.js — needed by the central edit):
 */

import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Hunt a random monster for coins, XP and a ticketcoin. 20-minute cooldown.",
  waitTimeHuntAgain: "Wait {time} to hunt again.",
  mentionWereKilledBy: "@{mention} You were killed by {monsterName}",
  successfullyFoundMonsternameMention: "Successfully found *{monsterName}*\n@{mention} You have killed it\nYou got:\n{coins} Coins\n{xp} XP\nLost -{damage} Health, {health} Health remaining\n\n+1 Ticket Coin",
  yourLevelDroppedBy: "Your level dropped by 1 because you died while hunting!\nYou lost 5 swords because you died while hunting!",
};

const COOLDOWN_MS = 1200000; // 20 minutes

const MONSTERS = [
  { area: 1, name: 'Goblin' }, { area: 1, name: 'Slime' }, { area: 1, name: 'Wolf' },
  { area: 2, name: 'Nymph' }, { area: 2, name: 'Skeleton' }, { area: 2, name: 'Wolf' },
  { area: 3, name: 'Baby Demon' }, { area: 3, name: 'Ghost' }, { area: 3, name: 'Zombie' },
  { area: 4, name: 'Imp' }, { area: 4, name: 'Witch' }, { area: 4, name: 'Zombie' },
  { area: 5, name: 'Ghoul' }, { area: 5, name: 'Giant Scorpion' }, { area: 5, name: 'Unicorn' },
  { area: 6, name: 'Baby Robot' }, { area: 6, name: 'Sorcerer' }, { area: 6, name: 'Unicorn' },
  { area: 7, name: 'Cecaelia' }, { area: 7, name: 'Giant Piranha' }, { area: 7, name: 'Mermaid' },
  { area: 8, name: 'Giant Crocodile' }, { area: 8, name: 'Nereid' }, { area: 8, name: 'Mermaid' },
  { area: 9, name: 'Demon' }, { area: 9, name: 'Harpy' }, { area: 9, name: 'Killer Robot' },
  { area: 10, name: 'Dullahan' }, { area: 10, name: 'Manticore' }, { area: 10, name: 'Killer Robot' },
  { area: 11, name: 'Baby Dragon' }, { area: 11, name: 'Young Dragon' }, { area: 11, name: 'Scaled Baby Dragon' },
  { area: 12, name: 'Kid Dragon' }, { area: 12, name: 'Not so young Dragon' }, { area: 12, name: 'Scaled Kid Dragon' },
  { area: 13, name: 'Definitely not so young Dragon' }, { area: 13, name: 'Teen Dragon' }, { area: 13, name: 'Scaled Teen Dragon' },
];

const num = (u, k, d = 0) => (typeof u[k] === 'number' && Number.isFinite(u[k]) ? u[k] : d);

function clockString(ms) {
  const d = isNaN(ms) ? '--' : Math.floor(ms / 86400000);
  const h = isNaN(ms) ? '--' : Math.floor(ms / 3600000) % 24;
  const m = isNaN(ms) ? '--' : Math.floor(ms / 60000) % 60;
  const s = isNaN(ms) ? '--' : Math.floor(ms / 1000) % 60;
  return `${d}d ${h}h ${m}m ${s}s`;
}

export default {
  name: 'hunter',
  category: 'rpg',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, db }) => {
    const user = db.getUser(m.sender);
    const now = Date.now();
    const last = num(user, 'lasthunt');
    const remaining = COOLDOWN_MS - (now - last);
    if (last > 0 && remaining > 0) {
      return m.reply.warn(fill(TEXT.waitTimeHuntAgain, { time: (clockString(remaining)) }));
    }

    const monster = MONSTERS[Math.floor(Math.random() * MONSTERS.length)];
    const monsterName = monster.name.toUpperCase();
    const coins = Math.floor(Math.random() * 100000);
    const xp = Math.floor(Math.random() * 10000);
    const damage = Math.floor(Math.random() * 100);

    user.health = num(user, 'health', 100) - damage;
    user.lasthunt = now;

    if (user.health < 0) {
      let msg = fill(TEXT.mentionWereKilledBy, { mention: (m.sender.split('@')[0]), monsterName });
      if (num(user, 'level') > 0 && num(user, 'sword') > 0) {
        user.level = num(user, 'level') - 1;
        user.sword = Math.max(0, num(user, 'sword') - 5);
        user.xp = Math.max(0, num(user, 'xp') - xp);
        msg += TEXT.yourLevelDroppedBy;
      }
      user.health = 100;
      db.save();
      return sock.sendMessage(m.from, { text: msg, mentions: [m.sender] }, { quoted: m });
    }

    user.coins = num(user, 'coins') + coins;
    user.xp = num(user, 'xp') + xp;
    user.tiketcoin = num(user, 'tiketcoin') + 1;
    db.save();

    const text =
      fill(TEXT.successfullyFoundMonsternameMention, { monsterName, mention: (m.sender.split('@')[0]), coins: (coins.toLocaleString('en-US')), xp: (xp.toLocaleString('en-US')), damage, health: (user.health) });
    await sock.sendMessage(m.from, { text, mentions: [m.sender] }, { quoted: m });
  },
};
