import { Button } from '../../lib/moonsonKit.js';
import { nativeCarouselCard } from '../../lib/interactiveKit.js';
import capabilities from '../../core/capabilities.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import brand from '../../../config/brand.js';
import owner from '../../../config/owner.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Server hosting plans with an interactive plan picker card.',
  planLine: '{medal} *{ram} RAM Server* — {price} GHS',
  body: '`{botName} Pterodactyl Server Store` 🖥️\n{plans}\n\nHigh-performance Pterodactyl servers.\nPrices from *{cheapest} GHS* to *{priciest} GHS*.\n\nAll plans include:\n» Full Root Access\n» 24/7 Uptime\n» Free SSL\n» Dedicated IP\n» One-Click Apps\n» Instant Setup\n\n💡 *Tap a plan below to order it* — the owner approves, you get a DM. Custom plans? Message the owner.\n\n_Your server, your rules._ ♥︎',
  cardTitle: '🖥️ {botName} Store',
  hosting: 'Pterodactyl Hosting',
  plansWord: 'plans',
  cardSubtitle: '{hosting} · {count} {plans}',
  copyright: '© {botName}',
  orderPlan: 'Order a Plan',
  serverPlans: 'Server Plans',
  planName: '{ram} RAM Server',
  planRowDesc: '{price} GHS · Tap to order',
  systemInfo: 'System Info',
  systemInfoButton: '⚡ {label}',
  mainMenuButton: '📋 {label}',
  orderNow: 'Order Now',
  orderNowButton: '💬 {label}',
  planCaption: '*{ram} RAM Server*\n\n💰 {price} GHS / month\n\n» Full Root Access\n» 24/7 Uptime\n» Free SSL\n» Dedicated IP\n» Instant Setup',
  planFooter: 'Plan {index} of {total}',
  orderThisPlan: '🛒 Order This Plan',
  carouselText: '🖥️ {botName} Server Store — swipe through the plans',
  renderAction: 'Rendering the store card',
};

const DEFAULT_PLANS = [
  { ram: '1GB',  price: 10 },
  { ram: '2GB',  price: 20 },
  { ram: '3GB',  price: 30 },
  { ram: '4GB',  price: 40 },
  { ram: '5GB',  price: 50 },
  { ram: '6GB',  price: 60 },
  { ram: '8GB',  price: 80 },
  { ram: '10GB', price: 100 },
];

function loadPlans() {
  try {
    const raw = process.env.STORE_PLANS;
    if (!raw) return DEFAULT_PLANS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return DEFAULT_PLANS;
}

export default {
  name: 'store',
  aliases: ['servers', 'hosting'],
  category: 'general',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';
    try {
      const plans = loadPlans();
      const phone = (owner.ownerNumber || '').replace(/[^0-9]/g, '');
      const cheapest = plans.reduce((a, b) => (a.price <= b.price ? a : b));
      const priciest = plans.reduce((a, b) => (a.price >= b.price ? a : b));

      const listText = plans
        .map((plan, i) => fill(TEXT.planLine, { medal: i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`, ram: plan.ram, price: plan.price }))
        .join('\n');

      const bodyText = fill(TEXT.body, {
        botName: brand.name, plans: listText,
        cheapest: cheapest.price, priciest: priciest.price,
      });

      const card = new Button(sock)
        .setTitle(fill(TEXT.cardTitle, { botName: toSmallcaps(brand.name) }))
        .setSubtitle(fill(TEXT.cardSubtitle, { hosting: toSmallcaps(TEXT.hosting), count: plans.length, plans: toSmallcaps(TEXT.plansWord) }))
        .setBody(bodyText)
        .setFooter(brand.copyright || fill(TEXT.copyright, { botName: brand.name }));

      card.addSelection(toSmallcaps(TEXT.orderPlan));
      card.makeSection(toSmallcaps(TEXT.serverPlans));
      for (const plan of plans) {
        card.makeRow(
          '',
          fill(TEXT.planName, { ram: plan.ram }),
          fill(TEXT.planRowDesc, { price: plan.price }),
          `${p}order ${String(plan.ram).toLowerCase()}`,
        );
      }

      card.addReply(fill(TEXT.systemInfoButton, { label: toSmallcaps(TEXT.systemInfo) }), `${p}ping`);
      card.addReply(fill(TEXT.mainMenuButton, { label: toSmallcaps(strings.menu.mainMenu) }), `${p}menu`);
      card.addUrl(fill(TEXT.orderNowButton, { label: toSmallcaps(TEXT.orderNow) }), brand.contact?.link || `https://wa.me/${phone}`);

      if (capabilities.nativeFlow) {
        try {
          const cards = plans.map((plan, i) => ({
            image: { url: ASSET_URLS.menuBanner },
            caption: fill(TEXT.planCaption, { ram: plan.ram, price: plan.price }),
            footer: fill(TEXT.planFooter, { index: i + 1, total: plans.length }),
            nativeFlow: [{ text: TEXT.orderThisPlan, id: `${p}order ${String(plan.ram).toLowerCase()}` }],
          }));
          await nativeCarouselCard(sock, m.from, {
            cards,
            text: fill(TEXT.carouselText, { botName: brand.name }),
            footer: brand.copyright || fill(TEXT.copyright, { botName: brand.name }),
          }, { quoted: m });
          return;
        } catch (err) {
          console.warn('[store] native carousel failed, falling back to button card:', err.message);
        }
      }

      await card.send(m.from, { quoted: m });
    } catch (err) {
      console.error('[store] Error:', err);
      return await m.reply.error(fill(strings.common.failedAction, { action: TEXT.renderAction, error: err.message }));
    }
  },
};
