import { baileysBridge } from '../../core/baileysBridge.js';
import { buildFakeProductQuote } from '../../lib/waUtils.js';
import { buildCategoryIndex, categoryEmoji } from '../../lib/commandDirectory.js';
import { buildReceiptListing } from './yonoMenu.js';
import { toSmallcaps } from '../../lib/text.js';
import { pairPageUrl } from '../../lib/brand.js';
import { CROWN_JPEG_THUMBNAIL } from '../crownThumbnail.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Nexora Prime — best of menus 1-8: offer banner, dashboard, category picker, receipt footer',
  offer: '🎁 Free Premium Access — Expires Soon',
  counts: '{commands} commands • {categories} categories',
  browse: '📂 Browse Categories',
  contactDev: '📞 Contact Dev',
  pairingPortal: '🌐 Nexora Pairing Portal',
  menuStyles: '🎨 Menu Styles',
  channel: '📣 Official Channel',
  footer: 'Relax and live 🗽',
};

const CHANNEL_URL = 'https://whatsapp.com/channel/0029Vb7eSHf42Dcmdd3XA326';

export const primeMenu = {
  id: 9,
  name: 'prime',
  description: TEXT.description,
  supportedMessages: ['interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const p = menuData.prefix || '.';
    const name = menuData.pushName || 'there';
    const hour = new Date().getHours();
    const greeting = hour < 12 ? strings.menu.greetingMorning
      : hour < 17 ? strings.menu.greetingAfternoon : strings.menu.greetingEvening;
    const cats = Object.keys(menuData.categories || {});
    const byCat = buildCategoryIndex();

    const body = [
      `*${menuData.botName}*`,
      fill(TEXT.counts, { commands: menuData.totalCommands, categories: cats.length }),
      '─────────────────',
      `╭┈┈⬡「 *BOT INFO* 」`,
      `┃ ✧ NAME : ${menuData.botName}   ✧ MODE : PUBLIC`,
      `┃ ✧ UPTIME : ${menuData.uptime}   ✧ USERS : ${menuData.users}`,
      `┃ ✧ PREFIX : ${p}   ✧ GROUPS : ${menuData.groups}`,
      `╰┈┈┈┈┈┈┈┈⬡`,
      `${greeting}, *${name}!*`,
      `👤 USER INFO`,
      `├ Name : ${name}`,
      `└ Access : ${menuData.role}`,
      '─────────────────',
      `📌 Choose a category below`,
    ].join('\n');

    const rows = [...byCat.entries()].map(([cat, cmds]) => ({
      id: `${p}help ${cat}`,
      title: `${categoryEmoji(cat)} ${toSmallcaps(cat)} (${cmds.length})`,
      description: cmds.slice(0, 4).map(c => c.name).join(', ') + (cmds.length > 4 ? ` … +${cmds.length - 4}` : ''),
    }));

    const { footer: receipt } = buildReceiptListing(menuData.categories, p);

    const fakeProductQuote = buildFakeProductQuote({
      title: menuData.botName,
      description: brand.description || `${brand.name} by ${brand.creator}`,
      currencyCode: 'BTC',
      priceAmount1000: 100000000,
      businessOwnerJid: '0@s.whatsapp.net',
      jpegThumbnail: CROWN_JPEG_THUMBNAIL,
    });

    return await baileysBridge.sendNativeFlow(sock, m.from, {
      text: body,
      footer: `${TEXT.footer}\n\n${receipt}`,
      image: CROWN_JPEG_THUMBNAIL,
      title: menuData.botName,
      offerText: TEXT.offer,
      offerUrl: brand.contact?.link || 'https://wa.me/moonson3',
      offerCode: 'NEXORA-FREE',
      offerExpiry: Math.floor(Date.now() / 1000) + (7 * 24 * 60 * 60),
      optionText: TEXT.browse,
      optionTitle: toSmallcaps(strings.menu.categories),
      buttons: [
        { text: TEXT.browse, sections: [{ title: toSmallcaps(strings.menu.categories), rows }] },
        { text: TEXT.contactDev, url: brand.contact?.link || 'https://wa.me/moonson3' },
        { text: TEXT.pairingPortal, url: pairPageUrl(), useWebview: true },
        { text: TEXT.menuStyles, id: `${p}menulist` },
        { text: TEXT.channel, url: CHANNEL_URL },
      ],
    }, { quoted: fakeProductQuote });
  },
};

export default primeMenu;
