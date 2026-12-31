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
  offer: '🎁 Free Premium',
  counts: '{commands} commands • {categories} categories',
  browse: 'View Categories',
  welcome: '👋 Welcome, {name}',
  contactDev: '📞 Contact Dev',
  pairingPortal: '🌐 Nexora Pairing Portal',
  explore: '🧭 Explore Commands',
  channel: '📣 Official Channel',
  footer: 'Λ NEXORA ALPHA',
};

const CHANNEL_URL = 'https://whatsapp.com/channel/0029Vb7eSHf42Dcmdd3XA326';

const CAT_DESC = {
  owner: 'Bot control & settings', general: 'Everyday commands', utility: 'Tools & helpers',
  group: 'Group management', download: 'Download media', media: 'Images, stickers & audio',
  fun: 'Games & entertainment', economy: 'Coins, shop & rewards', rpg: 'Adventure & leveling',
  ai: 'Chat & AI tools', anime: 'Anime & manga', channel: 'Channel tools', games: 'Mini games',
  logomaker: 'Logo & text art', scp: 'SCP database', standby: 'Standby tools', web: 'Web search & info',
  developer: 'Hash, JSON, JWT & UUID',
};

export const primeMenu = {
  id: 9,
  name: 'prime',
  description: TEXT.description,
  supportedMessages: ['interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const p = menuData.prefix || '.';
    const identity = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null).catch(() => null);
    const rawName = identity?.username || identity?.pushName || menuData.pushName;
    const name = rawName && !/^\d+$/.test(rawName) ? rawName : 'friend';
    const hour = new Date().getHours();
    const greeting = hour < 12 ? strings.menu.greetingMorning
      : hour < 17 ? strings.menu.greetingAfternoon : strings.menu.greetingEvening;
    const isOwner = await Promise.resolve(m.isOwner).catch(() => false);
    const access = isOwner ? '👑 Owner — full control'
      : menuData.role === 'Premium' ? '💎 Premium — all commands unlocked'
      : '👤 Member — standard commands';
    const cats = Object.keys(menuData.categories || {});
    const byCat = buildCategoryIndex();

    const body = '\u200b';
    const footer = [
      `╭┈┈⬡「 📊 *ɪɴꜰᴏ* 」`,
      `┃ ◦ Mode: *PUBLIC*`,
      `┃ ◦ Prefix: *${p}*`,
      `┃ ◦ Uptime: *${menuData.uptime}*`,
      `┃ ◦ Commands: *${menuData.totalCommands}*`,
      `╰┈┈⬡`,
      ``,
      `╭┈┈⬡「 👤 *ᴜsᴇʀ* 」`,
      `┃ ◦ Name: *${name}*`,
      `┃ ◦ Access: ${access}`,
      `╰┈┈⬡`,
      TEXT.footer,
    ].join('\n');

    const rows = [...byCat.entries()].map(([cat, cmds]) => ({
      id: `${p}menucat ${cat}`,
      title: `${categoryEmoji(cat)} ${toSmallcaps(cat)} - ${cmds.length}`,
      description: CAT_DESC[cat] || '',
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
      footer,
      image: ALPHA_HEADER_JPEG,
      title: 'NEXORA ALPHA',
      offerText: `${greeting}, ${name}!`,
      offerUrl: brand.contact?.link || 'https://wa.me/moonson3',
      offerCode: 'ALPHA',
      offerExpiry: Date.now() + (7 * 24 * 60 * 60 * 1000),
      optionText: '🚀 Start Here',
      optionTitle: fill(TEXT.welcome, { name }),
      buttons: [
        { text: TEXT.browse, icon: 'DOCUMENT', sections: [{ title: fill(TEXT.welcome, { name }), rows }] },
        { text: TEXT.contactDev, url: brand.contact?.link || 'https://wa.me/moonson3' },
        { text: TEXT.pairingPortal, url: pairPageUrl(), useWebview: true },
        { text: TEXT.explore, id: `${p}fulltext` },
        { text: TEXT.channel, url: CHANNEL_URL },
      ],
    }, { quoted: fakeProductQuote });
  },
};

export default primeMenu;
