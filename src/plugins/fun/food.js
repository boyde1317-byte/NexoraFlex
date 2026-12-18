/**
 * food.js — food roulette. Inspiration, not homework.
 *
 */
import { mixedCard } from '../../lib/interactiveKit.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Food roulette — a random dish with photo and a one-tap full recipe. Usage: .food [cuisine]",
  noCuisineCalledArgs: "No cuisine called \"{args}\" yet. Try: Italian, Chinese, Kenyan, Indian, Mexican, Japanese, American, Thai, French, Greek, Dutch, Turkish, Vietnamese, British…",
  couldNotRollDish: "Could not roll a dish: {error}",
  recipeServiceReturnedHttp: "Recipe service returned HTTP {status}.",
  noDishesFoundCuisine: "No dishes found for that cuisine.",
  theFoodGodsSilent: "The food gods are silent. Try again.",
  captionStrmealMeta: "🍽️ *{strMeal}*\n_{meta}_",
  hungryValue: "🤔 *Hungry?*\n\n{value}",
  footerNexoraValueRoulette: "NEXORA • {value} Roulette",
  labelFullRecipe: "📖 Full Recipe",
  labelAnother: "🎲 Another",
};

const BASE = 'https://www.themealdb.com/api/json/v1/1';

async function mealApi(path) {
  const res = await fetch(BASE + path, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(fill(TEXT.recipeServiceReturnedHttp, { status: (res.status) }));
  return res.json();
}

let cuisineCache = null; // [{ strArea }] — refreshed on miss
async function resolveArea(input) {
  if (!cuisineCache) {
    const list = await mealApi('/list.php?a=list');
    cuisineCache = list.meals || [];
  }
  const q = input.trim().toLowerCase();
  const hit = cuisineCache.find(a => a.strArea.toLowerCase() === q)
    || cuisineCache.find(a => a.strArea.toLowerCase().startsWith(q));
  return hit?.strArea || null;
}

function teaserSummary(meal) {
  const first = (meal.strInstructions || '').replace(/\s+/g, ' ').trim();
  const sentence = first.split(/(?<=[.!?])\s/)[0] || 'A tasty dish.';
  return sentence.length > 160 ? sentence.slice(0, 157) + '…' : sentence;
}

async function sendTeaser({ m, sock, meal, prefix }) {
  const p = prefix || '.';
  const meta = [meal.strArea, meal.strCategory].filter(Boolean).join(' • ');

  await sock.sendMessage(m.from, {
    image: { url: meal.strMealThumb },
    caption: fill(TEXT.captionStrmealMeta, { strMeal: (meal.strMeal), meta }),
  }, { quoted: m });

  await mixedCard(sock, m.from, {
    text: fill(TEXT.hungryValue, { value: (teaserSummary(meal)) }),
    footer: fill(TEXT.footerNexoraValueRoulette, { value: (meal.strArea || 'Food') }),
  }, [
    { kind: 'action', label: TEXT.labelFullRecipe, cmd: `${p}recipe id ${meal.idMeal}` },
    { kind: 'action', label: TEXT.labelAnother, cmd: `${p}food${meal.strArea ? ' ' + meal.strArea : ''}` },
  ], { quoted: m });
}

export default {
  name: 'food',
  aliases: ['hungry', 'eat', 'dinner'],
  category: 'fun',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';

    await withReactionStatus(m, async () => {
      try {
        let meal;
        if (args.length) {
          const area = await resolveArea(args.join(' '));
          if (!area) {
            return await m.reply.error(
              fill(TEXT.noCuisineCalledArgs, { args: (args.join(' ')) })
            );
          }
          const data = await mealApi(`/filter.php?a=${encodeURIComponent(area)}`);
          if (!data.meals?.length) throw new Error(TEXT.noDishesFoundCuisine);
          meal = data.meals[Math.floor(Math.random() * data.meals.length)];
          // filter.php omits instructions — hydrate via lookup
          const full = await mealApi(`/lookup.php?i=${meal.idMeal}`);
          meal = full.meals?.[0] || meal;
        } else {
          const data = await mealApi('/random.php');
          meal = data.meals?.[0];
          if (!meal) throw new Error(TEXT.theFoodGodsSilent);
        }
        await sendTeaser({ m, sock, meal, prefix: p });
      } catch (err) {
        await m.reply.error(fill(TEXT.couldNotRollDish, { error: (err.message) }));
        throw err;
      }
    });
  },
};
