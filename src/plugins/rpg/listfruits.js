/**
 * listfruits.js — .listfruits — show your fruit warehouse.
 *
 * Ported from LUNA MD plugins/rpg-buah.js.
 * Differences from the LUNA original:
 *   - `global.db.data.users[m.sender]` -> ctx `db.getUser(m.sender)`.
 *   - Every fruit count is read with a safe fallback (see DB FIELDS).
 * DB FIELDS (missing in NexoraFlex db.js — needed by the central edit):
 */

import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Show the fruit in your warehouse. Usage: .listfruits",
  yourFruitWarehouseValue: "[ *YOUR FRUIT WAREHOUSE* ]\n\n🍌 {value} Banana\n🍇 {value2} Grape\n🥭 {value3} Mango\n🍊 {value4} Orange\n🍎 {value5} Apple\n\n_Fruit sales are not wired up yet — the warehouse is view-only for now._",
};

const num = (u, k, d = 0) => (typeof u[k] === 'number' && Number.isFinite(u[k]) ? u[k] : d);

export default {
  name: 'listfruits',
  category: 'rpg',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, db }) => {
    const user = db.getUser(m.sender);
    const text =
      fill(TEXT.yourFruitWarehouseValue, { value: (num(user, 'pisang')), value2: (num(user, 'anggur')), value3: (num(user, 'mangga')), value4: (num(user, 'jeruk')), value5: (num(user, 'apel')) });
    await m.reply(text);
  },
};
