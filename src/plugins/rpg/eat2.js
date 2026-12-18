/**
 * eat2.js — .eat2 <dish> [amount] — eat a cooked meal to restore stamina.
 *
 * Ported from LUNA MD plugins/rpg-eat.js.
 * Differences from the LUNA original:
 *   - `global.db.data.users[m.sender]` -> ctx `db.getUser(m.sender)`;
 * DB FIELDS (missing in NexoraFlex db.js — needed by the central edit):
 */

// dish -> pretty label (same keys as cook2.js)
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Eat a cooked meal to restore stamina (+20 each). Usage: .eat2 <dish> [amount]",
  yourStaminaAlreadyFull: "Your stamina is already full.",
  youDoNotHave: "You do not have enough {label} (you have {value}).",
  nomNomAteCount: "Nom nom 🍽️ You ate {count} {label} (+{value} stamina → {stamina}/{maxStamina}).",
  foodRowsUsagePrefix: "╭──『 Food 』\n{rows}\n╰───────────────\n\nUsage: `{prefix}eat2 <dish> [amount]`",
};

const DISHES = {
  grilledchicken: 'Grilled Chicken',
  friedchicken: 'Fried Chicken',
  chickenopor: 'Chicken Opor',
  chickencurry: 'Chicken Curry',
  steak: 'Steak',
  rendang: 'Rendang',
  roastpork: 'Roast Pork',
  grilledfish: 'Grilled Fish',
  grilledcatfish: 'Grilled Catfish',
  grilledtilapia: 'Grilled Tilapia',
  grilledpomfret: 'Grilled Pomfret',
  grilledshrimp: 'Grilled Shrimp',
  grilledwhale: 'Grilled Whale',
  grilledcrab: 'Grilled Crab',
};

const STAMINA_PER_DISH = 20;
const MAX_STAMINA = 100;

const num = (u, k, d = 0) => (typeof u[k] === 'number' && Number.isFinite(u[k]) ? u[k] : d);

function listText(p) {
  const rows = Object.values(DISHES).map((label) => `│• *${label}*`).join('\n');
  return fill(TEXT.foodRowsUsagePrefix, { rows, prefix: (p) });
}

export default {
  name: 'eat2',
  category: 'rpg',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, args, prefix, db }) => {
    const p = prefix || '.';
    const user = db.getUser(m.sender);
    const type = (args[0] || '').toLowerCase();

    if (!type || !(type in DISHES)) return m.reply(listText(p));

    const count = args[1] ? Math.min(99, Math.max(1, parseInt(args[1], 10) || 1)) : 1;
    const label = DISHES[type];
    const stamina = num(user, 'stamina', 100);

    if (stamina >= MAX_STAMINA) return m.reply.warn(TEXT.yourStaminaAlreadyFull);
    if (num(user, type) < count) return m.reply.warn(fill(TEXT.youDoNotHave, { label, value: (num(user, type)) }));

    user[type] = num(user, type) - count;
    user.stamina = Math.min(MAX_STAMINA, stamina + STAMINA_PER_DISH * count);
    db.save();

    await m.reply.success(fill(TEXT.nomNomAteCount, { count, label, value: (STAMINA_PER_DISH * count), stamina: (user.stamina), maxStamina: (MAX_STAMINA) }));
  },
};
