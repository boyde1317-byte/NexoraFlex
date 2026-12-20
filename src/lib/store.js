// Order queue and prefix settings.
import { config } from '../../config/index.js';
import { db } from '../database/db.js';

const ORDER_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PENDING = 25;

const orders = new Map();
let seq = 0;

function prune() {
  const now = Date.now();
  for (const [id, o] of orders) {
    if (now - o.ts > ORDER_TTL_MS) orders.delete(id);
  }
}

export function fileOrder({ plan, price, note, buyerJid, buyerName, chatJid }) {
  prune();
  const mine = [...orders.values()].find(o => o.buyerJid === buyerJid);
  if (mine) {
    throw new Error(`You already have a pending order (*${mine.plan}*) — it must be approved, denied, or expire before you file another.`);
  }
  if (orders.size >= MAX_PENDING) {
    throw new Error('Order queue is full — the owner needs to clear it first.');
  }
  const id = `O${String(++seq).padStart(3, '0')}`;
  const order = { id, plan, price, note, buyerJid, buyerName, chatJid, ts: Date.now() };
  orders.set(id, order);
  return order;
}

export function listOrders() {
  prune();
  return [...orders.values()].sort((a, b) => b.ts - a.ts);
}

export function peekOrder(idOrPlan) {
  prune();
  const key = String(idOrPlan || '').toLowerCase().replace(/\s+/g, '');
  const byId = orders.get(key) || orders.get(key.toUpperCase()) || null;
  if (byId) return byId;
  return [...orders.values()].find(o => o.plan.toLowerCase().replace(/\s+/g, '') === key) || null;
}

export function takeOrder(idOrPlan) {
  const o = peekOrder(idOrPlan);
  if (o) orders.delete(o.id);
  return o;
}

export const ORDER_TTL_LABEL = '~24 hours';


function normalizePrefixes(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .filter(prefix => typeof prefix === 'string')
    .map(prefix => prefix.trim())
    .filter(prefix => prefix.length > 0 && prefix.length <= 3 && !/[a-zA-Z0-9]/.test(prefix))
  )];
}

export function getPrefixSettings(sock) {
  const saved = (sock ? db.getSessionSettings(sock) : db.getSettings())?.prefix;
  const hasSavedSetting = Array.isArray(saved);
  const prefixes = hasSavedSetting ? normalizePrefixes(saved) : normalizePrefixes(config.prefix);
  const noPrefix = hasSavedSetting && prefixes.length === 0;
  const defaults = normalizePrefixes(config.prefix);

  return {
    prefixes,
    noPrefix,
    acceptedPrefixes: noPrefix ? defaults : prefixes,
    displayPrefix: prefixes[0] || defaults[0] || '.',
  };
}

export function parseCommandInput(body, settings = getPrefixSettings()) {
  const text = String(body ?? '').trimStart();
  if (!text.trim()) return null;

  const prefix = settings.acceptedPrefixes.find(candidate => candidate && text.startsWith(candidate));
  if (prefix) {
    return {
      prefix,
      text: text.slice(prefix.length).trim(),
      hadPrefix: true,
      noPrefixMode: settings.noPrefix,
    };
  }

  if (settings.noPrefix) {
    return { prefix: '', text: text.trim(), hadPrefix: false, noPrefixMode: true };
  }

  return null;
}
