/**
 * farm2.js — .farm2 — plant 500 of every seed and harvest fruit.
 *
 * Ported from LUNA MD plugins/rpg-berkebon.js (command garden/farm).
 * Named farm2 because NEXORA MD already ships .farm (the plot garden in
 * Differences from the LUNA original:
 *   - global.db.data.users[m.sender] -> ctx db.getUser(m.sender). Seed
 *     the user record, defaulting to 0; db.save() persists them.
 *   - NOTE: NEXORA MD's shop does not sell bibit* seeds yet, so this
 */
import { getDisplayName } from '../../lib/displayName.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Plant 500 of every seed and harvest fruit. Cooldown: 30 minutes.",
  makeSureHaveAll: "*Make sure you have all the seeds*\n• Apple Seeds\n• Mango Seeds\n• Orange Seeds\n• Banana Seeds\n• Grape Seeds\n\nExample:\n{prefix}shop buy bibitmangga 500",
  youHaveAlreadyPlanted: "You have already planted before.\nWait {time} more.",
  yourLabelSeedsLess: "Your {label} Seeds are less than *{seedCost}*",
  congratulationsNameGotPisang: "Congratulations {name}!\nYou got:\n+{pisang} Banana\n+{mangga} Mango\n+{anggur} Grape\n+{jeruk} Orange\n+{apel} Apple\n\n{prefix}inventory to see your bag.",
  timeGardenAgain: "Time to garden again 🌱",
  hHoursMinMinutes: "{h} Hours {min} Minutes {s} Seconds",
};

const TIMEOUT_MS = 1800000; // 30 minutes
const SEED_COST = 500;
const SEEDS = [
  ['bibitapel', 'apel', 'Apple'],
  ['bibitanggur', 'anggur', 'Grape'],
  ['bibitmangga', 'mangga', 'Mango'],
  ['bibitpisang', 'pisang', 'Banana'],
  ['bibitjeruk', 'jeruk', 'Orange'],
];

export default {
  name: 'farm2',
  aliases: [],
  category: 'economy',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { groupOnly: true },
  execute: async ({ m, sock, db, prefix }) => {
    const p = prefix || '.';
    const user = db.getUser(m.sender);

    const missing = SEEDS.filter(([seed]) => !(user[seed] ?? 0));
    if (missing.length) {
      return await m.reply(
        fill(TEXT.makeSureHaveAll, { prefix: (p) })
      );
    }

    const now = Date.now();
    const readyAt = (user.lastberkebon ?? 0) + TIMEOUT_MS;
    if (now < readyAt) {
      return await m.reply(fill(TEXT.youHaveAlreadyPlanted, { time: (msToTime(readyAt - now)) }));
    }

    for (const [seed, , label] of SEEDS) {
      if ((user[seed] ?? 0) < SEED_COST) return await m.reply(fill(TEXT.yourLabelSeedsLess, { label, seedCost: (SEED_COST) }));
    }

    const yields = Object.fromEntries(SEEDS.map(([, fruit]) => [fruit, Math.floor(Math.random() * 500)]));
    for (const [seed, fruit] of SEEDS) {
      user[fruit] = (user[fruit] ?? 0) + yields[fruit];
      user[seed] -= SEED_COST;
    }
    user.tiketcoin = (user.tiketcoin ?? 0) + 1;
    user.lastberkebon = now;
    db.save();

    const name = await getDisplayName(sock, m.sender);
    await m.reply(
      fill(TEXT.congratulationsNameGotPisang, { name, pisang: (yields.pisang), mangga: (yields.mangga), anggur: (yields.anggur), jeruk: (yields.jeruk), apel: (yields.apel), prefix: (p) })
    );
    setTimeout(() => {
      sock.sendMessage(m.from, { text: TEXT.timeGardenAgain }, { quoted: m }).catch(() => {});
    }, TIMEOUT_MS);
  },
};

function msToTime(ms) {
  const s = Math.floor((ms / 1000) % 60);
  const min = Math.floor((ms / (1000 * 60)) % 60);
  const h = Math.floor((ms / (1000 * 60 * 60)) % 24);
  return fill(TEXT.hHoursMinMinutes, { h, min, s });
}
