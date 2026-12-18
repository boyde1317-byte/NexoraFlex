// Menu 6 (dashboardSelect): copy rides in the grey footer (DIM_BODY),
// category rows drill into `help <category>` (`menu <arg>` picks a style).
// Header image is uploaded at runtime; signed CDN URLs expire and render
// as "Update WhatsApp". Offer copy_code/expiry are proto data.
import crypto from 'node:crypto';
import { prepareWAMessageMedia } from 'baileys';
import { db } from '../../database/db.js';
import { resolveDisplayIdentity } from '../../lib/identity.js';
import { DIM_BODY } from '../../lib/dimCard.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { CROWN_JPEG_THUMBNAIL } from '../crownThumbnail.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Select card — image header, dashboard footer, promotion-styled category picker in a bottom sheet',
  intro: 'I am an automated system (WhatsApp Bot) that can help you run commands, search and pull information, all inside WhatsApp.',
  dashboard: 'Dashboard',
  library: 'Library',
  libraryName: 'Baileys',
  web: 'Web',
  welcomeName: 'Hi, welcome {name}',
  firstStep: 'First Step',
  registerFirst: 'Register First',
  registerDesc: 'Unlock every feature',
  menuCategories: 'Menu categories — {botName}',
  allMenus: 'All Menus',
  featuresAvailable: '{count} features available',
  ownerChat: 'Owner Chat',
  ownerChatDesc: 'Contact the owner if something breaks',
  botInfoDesc: 'Version, uptime and system details',
  official: '{botName} OFFICIAL',
  framework: 'WhatsApp automation framework',
  select: 'Select',
  there: 'there',
};

const WEB_LINK = brand.contact?.link || 'https://wa.me/moonson3';

function clockString(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':');
}

function buildDashboardText({ tag, botName, uptime, stats }) {
  return [
    `${fill(strings.menu.hiUser, { name: tag })}!`,
    TEXT.intro,
    '',
    toSmallcaps(TEXT.dashboard),
    `╰ ▸ ${toSmallcaps(strings.menu.botName)} : ${botName}`,
    `    ▸ ${toSmallcaps(TEXT.library)} : ${TEXT.libraryName}`,
    `    ▸ ${toSmallcaps(strings.menu.uptime)} : ${uptime}`,
    '',
    `*${toSmallcaps(strings.menu.statisticsTitle)}*`,
    `╰ ▸ ${toSmallcaps(TEXT.web)} : ${WEB_LINK}`,
    `    ▸ ${toSmallcaps(strings.menu.registeredUsers)} : ${stats.users}`,
    `    ▸ ${toSmallcaps(strings.menu.bannedUsers)} : ${stats.bannedUsers}`,
    `    ▸ ${toSmallcaps(strings.menu.premiumUsers)} : ${stats.premiumUsers}`,
    '',
    `> ${strings.menu.reportBug}`,
  ].join('\n');
}

function buildSections({ p, name, botName, totalCommands, categories }) {
  const countOf = (cat) => (categories?.[cat] || []).length;

  const categoryRows = Object.keys(categories || {})
    .sort()
    .map((cat) => ({
      title: cat.toUpperCase(),
      description: fill(strings.menu.commandsAvailable, { count: countOf(cat) }),
      id: `${p}help ${cat}`,
    }));

  return [
    {
      title: fill(TEXT.welcomeName, { name }),
      highlight_label: TEXT.firstStep,
      rows: [
        {
          title: TEXT.registerFirst,
          description: TEXT.registerDesc,
          id: `${p}verify`,
        },
      ],
    },
    {
      title: fill(TEXT.menuCategories, { botName }),
      highlight_label: TEXT.allMenus,
      rows: [
        {
          title: strings.menu.allMenu,
          description: fill(TEXT.featuresAvailable, { count: totalCommands }),
          id: `${p}help`,
        },
        ...categoryRows,
      ],
    },
    {
      title: strings.menu.ownerInfo,
      highlight_label: strings.menu.owner,
      rows: [
        {
          title: TEXT.ownerChat,
          description: TEXT.ownerChatDesc,
          id: `${p}owner`,
        },
        {
          title: strings.menu.botInfo,
          description: TEXT.botInfoDesc,
          id: `${p}about`,
        },
      ],
    },
  ];
}

export function buildMenu6MessageParams({ botName, webLink = WEB_LINK, now = Date.now() }) {
  return {
    limited_time_offer: {
      text: botName,
      url: webLink,
      copy_code: toSmallcaps(botName),
      // Milliseconds here; far-future keeps the banner active.
      expiration_time: now * 999,
    },
    bottom_sheet: {
      in_thread_buttons_limit: 0,
      divider_indices: [1, 2],
      list_title: botName,
      button_title: '\u25b8',
    },
    tap_target_configuration: {
      title: fill(TEXT.official, { botName }),
      description: brand.description || TEXT.framework,
      canonical_url: webLink,
      domain: webLink,
      button_index: 0,
    },
  };
}

export function buildMenu6Buttons({ p, sections, webLink = WEB_LINK }) {
  return [
    {
      name: 'single_select',
      buttonParamsJson: JSON.stringify({
        title: TEXT.select,
        icon: 'PROMOTION',
        sections,
      }),
    },
    {
      name: 'cta_url',
      buttonParamsJson: JSON.stringify({
        display_text: strings.menu.owner,
        url: webLink,
      }),
    },
    {
      name: 'quick_reply',
      buttonParamsJson: JSON.stringify({
        display_text: strings.menu.allMenu,
        id: `${p}help`,
      }),
    },
  ];
}

export const dashboardSelectMenu = {
  id: 6,
  name: 'dashboardSelect',
  description: TEXT.description,
  supportedMessages: ['interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const jid = m.from || m.key?.remoteJid || m.chat;
    const botName = menuData.botName || brand.name;
    const p = menuData.prefix || '.';
    const totalCommands = menuData.totalCommands ?? 0;

    // Username first, phone digits next — never the raw LID.
    const identity = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? jid : null);
    const number = identity?.number || null;
    const name = identity?.username || number || identity?.pushName || TEXT.there;
    const tag = number ? `@${number}` : identity?.username ? `@${identity.username}` : TEXT.there;

    const stats = db.getStats();
    const uptime = clockString(process.uptime());

    // Upload the banner; hand-set media fields on a URL get rejected.
    let headerImage = null;
    try {
      ({ imageMessage: headerImage } = await prepareWAMessageMedia(
        { image: CROWN_JPEG_THUMBNAIL },
        { upload: sock.waUploadToServer },
      ));
    } catch (err) {
      console.warn('[dashboardSelect] header upload failed, sending header-less:', err.message);
    }

    const footerText = buildDashboardText({ tag, botName, uptime, stats });
    const sections = buildSections({
      p,
      name,
      botName,
      totalCommands,
      categories: menuData.categories,
    });

    const messageParams = buildMenu6MessageParams({ botName });

    const interactiveMessage = {
      header: headerImage
        ? { imageMessage: headerImage, hasMediaAttachment: true }
        : { title: botName, hasMediaAttachment: false },
      body: { text: DIM_BODY },
      footer: { text: footerText },
      nativeFlowMessage: {
        buttons: buildMenu6Buttons({ p, sections }),
        messageParamsJson: JSON.stringify(messageParams),
      },
      contextInfo: {
        mentionedJid: number ? [`${number}@s.whatsapp.net`] : [m.sender],
        pairedMediaType: 0,
      },
    };

    await sock.relayMessage(jid, {
      interactiveMessage,
      messageContextInfo: {
        deviceListMetadata: {},
        deviceListMetadataVersion: 2,
        messageSecret: crypto.randomBytes(32),
      },
    }, {
      additionalNodes: [{
        tag: 'biz',
        attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: '1710184201' },
        content: [
          { tag: 'engagement', attrs: { customer_service_state: 'open', conversation_state: 'open' } },
          { tag: 'interactive', attrs: { type: 'native_flow', v: '1' }, content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }] },
        ],
      }],
    });
  },
};

export default dashboardSelectMenu;
