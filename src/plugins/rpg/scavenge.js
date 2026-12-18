/**
 * scavenge.js — .scavenge — scavenge for bottles, cans and cardboard.
 *
 * Ported from LUNA MD plugins/rpg-mulung.js.
 * Differences from the LUNA original:
 *   - `global.db.data.users[m.sender]` -> ctx `db.getUser(m.sender)`;
 *     every count/timestamp is read with a safe fallback (see DB FIELDS).
 * DB FIELDS (missing in NexoraFlex db.js — needed by the central edit):
 */

import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Scavenge for bottles, cans and cardboard. 30-minute cooldown.",
  youTooTiredScavenge: "You are too tired to scavenge 😵\nWait *{time}* more.",
  yourScavengingResultsBottles: "*Your Scavenging Results* :\n- Bottles : *{bottles}*\n- Cardboard : *{cardboard}*\n- Cans : *{cans}*",
  timeScavengeAgain: "♻️ Time to *scavenge again*!",
};

const TIMEOUT_MS = 1800000; // 30 minutes

const num = (u, k, d = 0) => (typeof u[k] === 'number' && Number.isFinite(u[k]) ? u[k] : d);

function clockString(ms) {
  const h = isNaN(ms) ? '--' : Math.floor(ms / 3600000) % 24;
  const m = isNaN(ms) ? '--' : Math.floor(ms / 60000) % 60;
  const s = isNaN(ms) ? '--' : Math.floor(ms / 1000) % 60;
  return `${h}h ${m}m ${s}s`;
}

export default {
  name: 'scavenge',
  category: 'rpg',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, db }) => {
    const user = db.getUser(m.sender);
    const now = Date.now();
    const last = num(user, 'lastmulung');
    if (last > 0 && now - last < TIMEOUT_MS) {
      return m.reply.warn(fill(TEXT.youTooTiredScavenge, { time: (clockString(TIMEOUT_MS - (now - last))) }));
    }

    const bottles = Math.floor(Math.random() * 100);
    const cans = Math.floor(Math.random() * 40);
    const cardboard = Math.floor(Math.random() * 20);

    user.botol = num(user, 'botol') + bottles;
    user.kaleng = num(user, 'kaleng') + cans;
    user.kardus = num(user, 'kardus') + cardboard;
    user.lastmulung = now;
    db.save();

    await m.reply(
      fill(TEXT.yourScavengingResultsBottles, { bottles, cardboard, cans })
    );

    setTimeout(() => {
      sock.sendMessage(m.from, { text: TEXT.timeScavengeAgain }, { quoted: m }).catch(() => {});
    }, TIMEOUT_MS);
  },
};
