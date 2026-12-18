import { greyCopy, DIM_BODY } from '../../lib/dimCard.js';
// Menu 3 (commandDirectory): stat card + category picker drilling into
// `help <category>`, with the full text menu as fallback.

import { withChannelPill } from '../../lib/menuContext.js';
import capabilities from '../../core/capabilities.js';
import { baileysBridge } from '../../core/baileysBridge.js';
import { selectMenu } from '../../lib/interactiveKit.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { buildTextMenu } from '../formatter.js';
import { buildCategoryIndex, categoryEmoji } from '../../lib/commandDirectory.js';
import { CROWN_JPEG_THUMBNAIL } from '../crownThumbnail.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Native command directory — stat card + tappable category picker that drills into .help',
  intro: "Hey there! 🌾 I am {botName}, your friendly WhatsApp assistant.\nScroll below and view my capabilities *↓*",
  browseHint: 'Browse categories, pick a section, and you are good to go. Tap {prefix}help for the full details.',
  havingFun: '🐶 Having fun?',
  ping: 'Ping',
  everyCommand: 'every command',
  systemStats: 'System Stats',
  contactDev: 'Contact Dev',
};

// Styled brand name only when running under the brand name.
const displayName = (name) => (name === brand.name && brand.display?.name ? brand.display.name : name);

export const commandDirectoryMenu = {
  id: 3,
  name: 'commandDirectory',
  description: TEXT.description,
  supportedMessages: ['buttonsMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const p = menuData.prefix || '.';
    const byCat = buildCategoryIndex();

    // Tier 1: native category picker.
    if (capabilities.interactive && byCat.size) {
      try {
        const rows = [...byCat.entries()].map(([cat, cmds]) => ({
          id:    `${p}help ${cat}`,
          title: `${categoryEmoji(cat)} ${toSmallcaps(cat)} (${cmds.length})`,
          description: cmds.slice(0, 4).map(c => c.name).join(', ') + (cmds.length > 4 ? ` … +${cmds.length - 4}` : ''),
        }));

        const bodyText = [
          fill(TEXT.intro, { botName: menuData.botName || brand.name }),
          '',
          `👑 ${toSmallcaps(strings.menu.owner)}: *${menuData.ownerName || brand.creator}*`,
          `⏱ ${toSmallcaps(strings.menu.uptime)}: *${menuData.uptime}*`,
          `⚡ ${toSmallcaps(strings.menu.prefix)}: *${p}*`,
          `📦 *${byCat.size}* ${toSmallcaps(strings.menu.categories)}   *${menuData.totalCommands}* ${toSmallcaps(strings.menu.commands)}`,
          '',
          `_${fill(TEXT.browseHint, { prefix: p })}_`,
        ].join('\n');

        return await selectMenu(sock, m.from, {
          text:     DIM_BODY,
          title:    `${displayName(menuData.botName)}`,
          subtitle: ``,
          footer:   greyCopy(bodyText, TEXT.havingFun).footer,
          thumbnail: CROWN_JPEG_THUMBNAIL,
        }, `${toSmallcaps(strings.menu.browseCategories)}`, [
          { title: toSmallcaps(strings.menu.categories), rows },
        ], [
          { label: `${toSmallcaps(strings.menu.menuStyles)}`, cmd: `${p}menulist` },
          { label: `${toSmallcaps(strings.menu.fullTextList)}`, cmd: `${p}fulltext` },
          { label: `🏓 ${toSmallcaps(TEXT.ping)}`,          cmd: `${p}ping` },
        ], { quoted: m });
      } catch (err) {
        console.warn('[MENU commandDirectory] picker failed, falling back to text:', err.message);
      }
    }

    // Tier 2: full command list as a grey card.
    const imagePayload = CROWN_JPEG_THUMBNAIL;
    try {
      return await baileysBridge.sendCtaCard(sock, m.from, {
        dim:     true,
        body:    buildTextMenu(menuData),
        footer:  `${displayName(menuData.botName)} • ${toSmallcaps(TEXT.everyCommand)}`,
        title:   `✦ ${displayName(menuData.botName)} ✦`,
        thumbnail: imagePayload || undefined,
        buttons: [
          { text: `🎨 ${toSmallcaps(strings.menu.menuStyles)}`, id: `${p}menulist` },
          { text: `⚡ ${toSmallcaps(TEXT.systemStats)}`, id: `${p}menu` },
          { text: `📞 ${toSmallcaps(TEXT.contactDev)}`, url: brand.contact?.link || 'https://wa.me/moonson3' },
        ],
      }, { quoted: m });
    } catch (err) {
      console.warn('[MENU commandDirectory] grey card failed, sending plain text:', err.message);
    }
    if (imagePayload) {
      return await sock.sendMessage(m.from, {
        image: imagePayload,
        caption: buildTextMenu(menuData),
        contextInfo: withChannelPill(),
      }, { quoted: m });
    }
    return await sock.sendMessage(m.from, {
      text: buildTextMenu(menuData),
      contextInfo: withChannelPill(),
    }, { quoted: m });
  },
};

export default commandDirectoryMenu;
