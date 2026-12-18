/**
 * cook2.js — .cook2 <dish> [amount] — cook raw ingredients into meals.
 *
 * Ported from LUNA MD plugins/rpg-cook.js.
 * Differences from the LUNA original:
 *   - `global.db.data.users[m.sender]` -> ctx `db.getUser(m.sender)`;
 *     every ingredient/dish count is read with a safe fallback.
 * DB FIELDS (missing in NexoraFlex db.js — needed by the central edit):
 *   NOTE: chicken / pork / beef (cow) also appear as livestock in
 */

// dish -> [raw ingredient field, pretty label]
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Cook raw ingredients into meals. Usage: .cook2 <dish> [amount]",
  notEnoughIngredientsNeed: "❗ Not enough ingredients\nNeed: *{value} {ingredient}* and *{count} coal*",
  successfullyCookedCountLabel: "✅ Successfully cooked *{count} {label}* 🍽️",
  cookMenuRowsUsage: "🍳 *COOK MENU*\n\n{rows}\n\nUsage: `{prefix}cook2 <dish> [amount]`\nExample: `{prefix}cook2 grilledchicken 2`",
};

const RECIPES = {
  grilledchicken: ['chicken', 'Grilled Chicken'],
  friedchicken: ['chicken', 'Fried Chicken'],
  chickenopor: ['chicken', 'Chicken Opor'],
  chickencurry: ['chicken', 'Chicken Curry'],
  steak: ['beef', 'Steak'],
  rendang: ['beef', 'Rendang'],
  roastpork: ['pork', 'Roast Pork'],
  grilledfish: ['fish', 'Grilled Fish'],
  grilledcatfish: ['catfish', 'Grilled Catfish'],
  grilledtilapia: ['tilapia', 'Grilled Tilapia'],
  grilledpomfret: ['pomfret', 'Grilled Pomfret'],
  grilledshrimp: ['shrimp', 'Grilled Shrimp'],
  grilledwhale: ['whale', 'Grilled Whale'],
  grilledcrab: ['crab', 'Grilled Crab'],
};

const num = (u, k, d = 0) => (typeof u[k] === 'number' && Number.isFinite(u[k]) ? u[k] : d);

function menuText(p) {
  const rows = Object.entries(RECIPES)
    .map(([dish, [ingredient, label]]) => `▧ ${label} (\`${dish}\`) → 2 ${ingredient} + 1 coal`)
    .join('\n');
  return fill(TEXT.cookMenuRowsUsage, { rows, prefix: (p) });
}

export default {
  name: 'cook2',
  category: 'rpg',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, args, prefix, db }) => {
    const p = prefix || '.';
    const user = db.getUser(m.sender);
    const type = (args[0] || '').toLowerCase();
    const count = args[1] ? Math.min(5, Math.max(1, parseInt(args[1], 10) || 1)) : 1;

    if (!type || !(type in RECIPES)) return m.reply(menuText(p));

    const [ingredient, label] = RECIPES[type];
    if (num(user, ingredient) < count * 2 || num(user, 'coal') < count) {
      return m.reply.warn(fill(TEXT.notEnoughIngredientsNeed, { value: (2 * count), ingredient, count }));
    }

    user[ingredient] = num(user, ingredient) - count * 2;
    user.coal = num(user, 'coal') - count;
    user[type] = num(user, type) + count;
    db.save();

    await m.reply.success(fill(TEXT.successfullyCookedCountLabel, { count, label }));
  },
};
