/**
 * work.js — .work — claim your daily labor wages (+10 limit).
 *
 * Ported from LUNA MD plugins/rpg-nguli.js.
 * Differences from the LUNA original:
 *   - `global.db.data.users[m.sender]` -> ctx `db.getUser(m.sender)`;
 *     the timestamp and the limit are read with safe fallbacks
 *     (see DB FIELDS).
 *   - NOTE: NexoraFlex has no limit system today — `limit` is kept as
 * DB FIELDS (missing in NexoraFlex db.js — needed by the central edit):
 */

import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Claim your daily labor wages (+10 limit). Once per day.",
  youAlreadyClaimedLabor: "You already claimed your labor wages today — come back tomorrow.",
  congratulationsGotWageLimit: "_Congratulations, you got +{wage} limit_ (balance: {limit}).",
};

const COOLDOWN_MS = 86400000; // 24 hours
const WAGE = 10;

const num = (u, k, d = 0) => (typeof u[k] === 'number' && Number.isFinite(u[k]) ? u[k] : d);

export default {
  name: 'work',
  category: 'rpg',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, db }) => {
    const user = db.getUser(m.sender);
    const now = Date.now();
    const last = num(user, 'lastnguli');
    if (last > 0 && now - last < COOLDOWN_MS) {
      return m.reply.warn(TEXT.youAlreadyClaimedLabor);
    }
    user.limit = num(user, 'limit') + WAGE;
    user.lastnguli = now;
    db.save();
    await m.reply.success(fill(TEXT.congratulationsGotWageLimit, { wage: WAGE, limit: (user.limit) }));
  },
};
