import { baileysBridge } from '../../core/baileysBridge.js';
import { buildFakeProductQuote } from '../../lib/waUtils.js';
import { buildCategoryIndex, categoryEmoji } from '../../lib/commandDirectory.js';
import { toSmallcaps } from '../../lib/text.js';
import { pairPageUrl } from '../../lib/brand.js';
import { resolveDisplayIdentity } from '../../lib/identity.js';
import { CROWN_JPEG_THUMBNAIL } from '../crownThumbnail.js';
import { ALPHA_HEADER_JPEG } from '../alphaHeader.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Nexora Prime — best of menus 1-8: offer banner, dashboard, category picker, receipt footer',
  offer: '🎁 Free Premium Access — Expires Soon',
  counts: '{commands} commands • {categories} categories',
  browse: '🚀 Start Here',
  welcome: '👋 Welcome, {name} — what are we doing today?',
  contactDev: '📞 Contact Dev',
  pairingPortal: '🌐 Nexora Pairing Portal',
  explore: '🧭 Explore Commands',
  channel: '📣 Official Channel',
  footer: 'Λ NEXORA ALPHA',
};

const CHANNEL_URL = 'https://whatsapp.com/channel/0029Vb7eSHf42Dcmdd3XA326';

export const primeMenu = {
  id: 9,
  name: 'prime',
  description: TEXT.description,
  supportedMessages: ['interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const p = menuData.prefix || '.';
    const identity = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null).catch(() => null);
    const name = identity?.username || menuData.pushName || identity?.number || 'friend';
    const hour = new Date().getHours();
    const greeting = hour < 12 ? strings.menu.greetingMorning
      : hour < 17 ? strings.menu.greetingAfternoon : strings.menu.greetingEvening;
    const isOwner = await Promise.resolve(m.isOwner).catch(() => false);
    const access = isOwner ? '👑 Owner — full control'
      : menuData.role === 'Premium' ? '💎 Premium — all commands unlocked'
      : '👤 Member — standard commands';
    const cats = Object.keys(menuData.categories || {});
    const byCat = buildCategoryIndex();

    const body = [
      fill(TEXT.counts, { commands: menuData.totalCommands, categories: cats.length }),
      '─────────────────',
      `╭┈┈⬡「 *BOT INFO* 」`,
      `┃ ✧ MODE : PUBLIC   ✧ PREFIX : ${p}`,
      `┃ ✧ UPTIME : ${menuData.uptime}   ✧ USERS : ${menuData.users}`,
      `╰┈┈┈┈┈┈┈┈⬡`,
      `${greeting}, *${name}!*`,
      `👤 USER INFO`,
      `├ Name : ${name}`,
      `└ Access : ${access}`,
    ].join('\n');

    const rows = [...byCat.entries()].map(([cat, cmds]) => ({
      id: `${p}help ${cat}`,
      title: `${categoryEmoji(cat)} ${toSmallcaps(cat)} (${cmds.length})`,
      description: cmds.slice(0, 4).map(c => c.name).join(', ') + (cmds.length > 4 ? ` … +${cmds.length - 4}` : ''),
    }));

    const fakeProductQuote = buildFakeProductQuote({
      title: 'NEXORA ALPHA',
      description: brand.description || `${brand.name} by ${brand.creator}`,
      currencyCode: 'BTC',
      priceAmount1000: 100000000,
      businessOwnerJid: '0@s.whatsapp.net',
      jpegThumbnail: CROWN_JPEG_THUMBNAIL,
    });

    return await baileysBridge.sendNativeFlow(sock, m.from, {
      text: body,
      footer: TEXT.footer,
      image: ALPHA_HEADER_JPEG,
      title: 'NEXORA ALPHA',
      offerText: TEXT.offer,
      offerUrl: brand.contact?.link || 'https://wa.me/moonson3',
      offerCode: 'NEXORA-FREE',
      offerExpiry: Date.now() + (7 * 24 * 60 * 60 * 1000),
      optionText: TEXT.browse,
      optionTitle: fill(TEXT.welcome, { name }),
      buttons: [
        { text: TEXT.browse, sections: [{ title: fill(TEXT.welcome, { name }), rows }] },
        { text: TEXT.contactDev, url: brand.contact?.link || 'https://wa.me/moonson3' },
        { text: TEXT.pairingPortal, url: pairPageUrl(), useWebview: true },
        { text: TEXT.explore, id: `${p}fulltext` },
        { text: TEXT.channel, url: CHANNEL_URL },
      ],
    }, { quoted: fakeProductQuote });
  },
};

export default primeMenu;
