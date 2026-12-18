import { runRpgAction, RPG_COOLDOWN_LABEL } from '../economy/rpg.js';
import { withReactionStatus } from './cosmetics.js';

// --- Achievements (achievements.js) ---

export const ACHIEVEMENTS = [
  { id: 'first_doubloon', emoji: '🪙', name: 'First Doubloon',  desc: 'Hold your first coin',            tier: 'bronze', check: u => (u.coins ?? 0) >= 1 },
  { id: 'coin_collector', emoji: '💰', name: 'Coin Collector',  desc: 'Hold 5,000 coins at once',       tier: 'silver', check: u => (u.coins ?? 0) >= 5000 },
  { id: 'nexora_tycoon', emoji: '👑', name: 'Nexora Tycoon',    desc: 'Hold 100,000 coins at once',     tier: 'gold',   check: u => (u.coins ?? 0) >= 100000 },

  { id: 'rising_star',   emoji: '⭐', name: 'Rising Star',     desc: 'Reach level 5',                  tier: 'bronze', check: u => (u.level ?? 0) >= 5 },
  { id: 'veteran',       emoji: '🎖️', name: 'Veteran',          desc: 'Reach level 20',                tier: 'silver', check: u => (u.level ?? 0) >= 20 },
  { id: 'legend',        emoji: '🏆', name: 'Legend',           desc: 'Reach level 50',                 tier: 'gold',   check: u => (u.level ?? 0) >= 50 },

  { id: 'week_warrior',  emoji: '🔥', name: 'Week Warrior',     desc: 'Keep a 7-day daily streak',      tier: 'bronze', check: u => (u.streak ?? 0) >= 7 },
  { id: 'unbreakable',   emoji: '💎', name: 'Unbreakable',      desc: 'Keep a 30-day daily streak',     tier: 'gold',   check: u => (u.streak ?? 0) >= 30 },

  { id: 'reel_rookie',   emoji: '🎰', name: 'Reel Rookie',      desc: 'Win your first .slots spin',     tier: 'bronze', check: u => s(u).slotsWins >= 1 },
  { id: 'lucky_sevens',  emoji: '7️⃣', name: 'Lucky Sevens',    desc: 'Hit the 7-7-7 slots jackpot',     tier: 'gold',   check: u => s(u).slotsJackpot >= 1 },
  { id: 'card_shark',    emoji: '🃏', name: 'Card Shark',       desc: 'Win 5 blackjack hands',          tier: 'silver', check: u => s(u).bjWins >= 5 },

  { id: 'pickpocket',    emoji: '🥷', name: 'Pickpocket',       desc: 'Pull off your first .rob',       tier: 'bronze', check: u => s(u).robWins >= 1 },
  { id: 'master_thief',  emoji: '🎭', name: 'Master Thief',     desc: 'Pull off 10 successful .rob runs', tier: 'silver', check: u => s(u).robWins >= 10 },
  { id: 'hustler',       emoji: '🕶️', name: 'Hustler',          desc: 'Complete 10 successful .crime runs', tier: 'silver', check: u => s(u).crimeWins >= 10 },
  { id: 'heist_captain', emoji: '🏦', name: 'Heist Captain',    desc: 'Walk away from 3 successful .heist jobs', tier: 'gold', check: u => s(u).heistWins >= 3 },

  { id: 'wheel_regular', emoji: '🎡', name: 'Wheel Regular',   desc: 'Spin the wheel 7 times',        tier: 'bronze', check: u => s(u).spins >= 7 },

  { id: 'brave_heart',   emoji: '💌', name: 'Brave Heart',      desc: 'Send 10 anonymous confessions',  tier: 'silver', check: u => s(u).confesses >= 10 },
];

function safeCheck(def, user) {
  try { return def.check(user) === true; } catch { return false; }
}

const s = (u) => u?.stats ?? {};
const byId = new Map(ACHIEVEMENTS.map(a => [a.id, a]));

export const achievementById = (id) => byId.get(id);

const TIER_ORDER = { bronze: 0, silver: 1, gold: 2 };

export function newlyUnlocked(user) {
  const have = new Set(user?.achievements ?? []);
  return ACHIEVEMENTS
    .filter(a => !have.has(a.id) && safeCheck(a, user))
    .sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier]);
}

export function unlockLine(def) {
  return `🏆 *ACHIEVEMENT UNLOCKED!* ${def.emoji} *${def.name}*`;
}

export function grantAchievements(user, defs) {
  const have = new Set(user?.achievements ?? []);
  for (const d of defs) have.add(d.id);
  return [...have];
}

export function achievementGallery(user) {
  const have = new Set(user?.achievements ?? []);
  return {
    unlockedCount: have.size,
    total: ACHIEVEMENTS.length,
    tiers: ['bronze', 'silver', 'gold'].map(tier => ({
      tier,
      items: ACHIEVEMENTS.filter(a => a.tier === tier).map(a => ({
        ...a,
        unlocked: have.has(a.id),
      })),
    })),
  };
}

// --- Farm (farm.js) ---

export const FARM_CROPS = {
  carrot:     { name: '🥕 Carrot',     growMs: 5 * 60_000,   xp: 50,  sellPrice: 30,  seedPrice: 10 },
  tomato:     { name: '🍅 Tomato',     growMs: 10 * 60_000,  xp: 80,  sellPrice: 50,  seedPrice: 20 },
  corn:       { name: '🌽 Corn',       growMs: 15 * 60_000,  xp: 120, sellPrice: 80,  seedPrice: 35 },
  herb:       { name: '🌿 Herbs',      growMs: 25 * 60_000,  xp: 180, sellPrice: 120, seedPrice: 50 },
  potato:     { name: '🥔 Potato',     growMs: 20 * 60_000,  xp: 150, sellPrice: 100, seedPrice: 45 },
  strawberry: { name: '🍓 Strawberry', growMs: 30 * 60_000,  xp: 200, sellPrice: 150, seedPrice: 60 },
  watermelon: { name: '🍉 Watermelon', growMs: 60 * 60_000,  xp: 350, sellPrice: 300, seedPrice: 100 },
  pumpkin:    { name: '🎃 Pumpkin',    growMs: 120 * 60_000, xp: 500, sellPrice: 500, seedPrice: 150 },
};

export const FARM_BASE_PLOTS = 3;
export const FARM_MAX_PLOTS = 9;
const UPGRADE_BASE_COST = 250;

export function getFarm(user) {
  if (!user.farm || typeof user.farm !== 'object') user.farm = { plots: [], seeds: {}, crops: {} };
  if (!Array.isArray(user.farm.plots)) user.farm.plots = [];
  if (!user.farm.seeds || typeof user.farm.seeds !== 'object') user.farm.seeds = {};
  if (!user.farm.crops || typeof user.farm.crops !== 'object') user.farm.crops = {};
  if (typeof user.farm.upgrades !== 'number') user.farm.upgrades = 0;
  return user.farm;
}

export function plotCapacity(farm) {
  return Math.min(FARM_MAX_PLOTS, FARM_BASE_PLOTS + (farm.upgrades | 0));
}

export function upgradeCost(farm) {
  return UPGRADE_BASE_COST * plotCapacity(farm);
}

export function plotStatus(farm, now = Date.now()) {
  return farm.plots.map((p, i) => {
    const crop = FARM_CROPS[p.crop];
    const remaining = Math.max(0, crop.growMs - (now - p.plantedAt));
    return { index: i, crop: p.crop, name: crop.name, plantedAt: p.plantedAt, remaining, ready: remaining <= 0 };
  });
}

export function plantSeed(farm, cropKey, now = Date.now()) {
  const crop = FARM_CROPS[cropKey];
  if (!crop) return { ok: false, reason: 'unknown-crop' };
  if ((farm.seeds[cropKey] || 0) < 1) return { ok: false, reason: 'no-seed' };
  if (farm.plots.length >= plotCapacity(farm)) return { ok: false, reason: 'plots-full' };
  farm.seeds[cropKey]--;
  if (farm.seeds[cropKey] <= 0) delete farm.seeds[cropKey];
  farm.plots.push({ crop: cropKey, plantedAt: now });
  return { ok: true, crop };
}

export function harvestPlots(farm, now = Date.now()) {
  const keep = [];
  const harvested = [];
  let xp = 0;
  for (const plot of farm.plots) {
    const crop = FARM_CROPS[plot.crop];
    if (now - plot.plantedAt >= crop.growMs) {
      const qty = Math.floor(Math.random() * 3) + 2;
      farm.crops[plot.crop] = (farm.crops[plot.crop] || 0) + qty;
      xp += crop.xp;
      harvested.push({ crop: plot.crop, name: crop.name, qty });
    } else {
      keep.push(plot);
    }
  }
  farm.plots = keep;
  return { harvested, xp };
}

export function sellCrops(farm, cropKey = 'all') {
  const keys = cropKey === 'all' ? Object.keys(farm.crops) : [cropKey];
  const items = [];
  let total = 0;
  for (const key of keys) {
    const qty = farm.crops[key] || 0;
    const crop = FARM_CROPS[key];
    if (!crop || qty < 1) continue;
    const coins = qty * crop.sellPrice;
    total += coins;
    delete farm.crops[key];
    items.push({ crop: key, name: crop.name, qty, coins });
  }
  return { ok: items.length > 0, items, total };
}

export function formatGrowTime(ms) {
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.floor((ms % 60_000) / 1000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0) return `${h}h ${m}m`;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

// --- RPG plugin factory (rpgPluginFactory.js) ---

export function makeActionPlugin(action, emoji, blurb) {
  return {
    name: action,
    category: 'rpg',
    description: `${blurb} Cooldown: ${RPG_COOLDOWN_LABEL}.`,
    cooldown: 3000,
    execute: async ({ m }) => {
      await withReactionStatus(m, async () => {
        try {
          const result = await runRpgAction(m.sender, action);
          const loot = result.item
            ? `\n\n🎒 Bag: +${result.qty} ${result.item}\n✨ +${result.xpGained} XP`
            : `\n\n✨ +${result.xpGained} XP for the effort`;
          await m.reply.success(`${emoji} ${result.message}${loot}`);
        } catch (err) {
          await m.reply.warn(err.message);
        }
      });
    },
  };
}
