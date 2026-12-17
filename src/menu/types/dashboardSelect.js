/**
 * Menu 6 — dashboardSelect (pick it with `.setmenu 6` / `.menu dashboardSelect`).
 *
 * Ported from the AZIM / astrobot "select card" menu: an interactiveMessage
 * whose entire copy rides in the grey `footer` (the body keeps a single
 * zero-width space, the dimCard house style), an image header, and a
 * nativeFlowMessage bottom sheet containing a promotion-styled single_select,
 * cta_url, and quick_reply buttons.
 * The picker carries three sections: a first-step register row, every live
 * command category, and an owner-info section.
 *
 * Differences from the source snippet:
 *   - The header image was a hardcoded mmg.whatsapp.net signed URL with
 *     hand-set mediaKey / fileSha256 / directPath. Those URLs expire, and a
 *     CDN URL with hand-set media fields is rejected by real clients (the
 *     whole message renders as "Update WhatsApp" — see the menu2.js note).
 *     The banner is uploaded at runtime with prepareWAMessageMedia instead,
 *     and the card is sent header-less if that upload fails.
 *   - Rows in the original pointed at `.menu all` / `.menu <category>`. In
 *     NexoraFlex `.menu <arg>` selects a menu STYLE, not a category, so the
 *     rows point at `.help` / `.help <category>` — the house drill-down,
 *     same as zapoMenu and menu2.
 *   - Nothing is hardcoded: bot name, owner link, prefix, uptime, command
 *     counts and the registered / banned / premium user counts come from
 *     menuData and db.getStats().
 *   - `conn` -> `sock`, `m.chat` -> `m.from`, Indonesian copy -> English,
 *     and the greeting name goes through resolveDisplayIdentity so a LID is
 *     never printed as if it were a phone number.
 */
import crypto from 'node:crypto';
import { prepareWAMessageMedia } from 'baileys';
import { db } from '../../database/db.js';
import { resolveDisplayIdentity } from '../../lib/identity.js';
import { DIM_BODY } from '../../lib/dimCard.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { CROWN_JPEG_THUMBNAIL } from '../crownThumbnail.js';
import brand from '../../../config/brand.js';

const WEB_LINK = brand.contact?.link || 'https://wa.me/moonson3';

/** HH:MM:SS — the uptime shape the source card uses. */
function clockString(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':');
}

function buildDashboardText({ tag, botName, uptime, stats }) {
  return [
    `Hi ${tag}!`,
    `I am an automated system (WhatsApp Bot) that can help you run commands, search and pull information, all inside WhatsApp.`,
    ``,
    `𝗗 𝗔 𝗦 𝗛 𝗕 𝗢 𝗔 𝗥 𝗗`,
    `╰ ▸ 𝗕𝗼𝘁 𝗡𝗮𝗺𝗲 : ${botName}`,
    `    ▸ 𝗟𝗶𝗯𝗿𝗮𝗿𝘆 : Baileys`,
    `    ▸ 𝗨𝗽𝘁𝗶𝗺𝗲 : ${uptime}`,
    ``,
    `*𝗦 𝗧 𝗔 𝗧 𝗜 𝗦 𝗧 𝗜 𝗖 𝗦*`,
    `╰ ▸ 𝗪𝗲𝗯 : ${WEB_LINK}`,
    `    ▸ 𝗥𝗲𝗴𝗶𝘀𝘁𝗲𝗿𝗲𝗱 𝗨𝘀𝗲𝗿 : ${stats.users}`,
    `    ▸ 𝗕𝗮𝗻𝗻𝗲𝗱 𝗨𝘀𝗲𝗿 : ${stats.bannedUsers}`,
    `    ▸ 𝗣𝗿𝗲𝗺𝗶𝘂𝗺 𝗨𝘀𝗲𝗿 : ${stats.premiumUsers}`,
    ``,
    `> Report it if you find a bug in a feature`,
  ].join('\n');
}

function buildSections({ p, name, botName, totalCommands, categories }) {
  const countOf = (cat) => (categories?.[cat] || []).length;

  const categoryRows = Object.keys(categories || {})
    .sort()
    .map((cat) => ({
      title: cat.toUpperCase(),
      description: `${countOf(cat)} commands available`,
      id: `${p}help ${cat}`,
    }));

  return [
    {
      title: `Hi, welcome ${name}`,
      highlight_label: 'First Step',
      rows: [
        {
          title: 'Register First',
          description: 'Unlock every feature',
          id: `${p}verify`,
        },
      ],
    },
    {
      title: `Menu categories — ${botName}`,
      highlight_label: 'All Menus',
      rows: [
        {
          title: 'All Menu',
          description: `${totalCommands} features available`,
          id: `${p}help`,
        },
        ...categoryRows,
      ],
    },
    {
      title: 'Owner info',
      highlight_label: 'Owner',
      rows: [
        {
          title: 'Owner Chat',
          description: 'Contact the owner if something breaks',
          id: `${p}owner`,
        },
        {
          title: 'Bot Info',
          description: 'Version, uptime and system details',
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
      // This fork/client expects milliseconds here. Keep the banner active,
      // matching the far-future timestamp used by its native-flow builders.
      expiration_time: now * 999,
    },
    bottom_sheet: {
      in_thread_buttons_limit: 0,
      divider_indices: [1, 2],
      list_title: botName,
      button_title: '\u25b8',
    },
    tap_target_configuration: {
      title: `${botName} OFFICIAL`,
      description: brand.description || 'WhatsApp automation framework',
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
        title: 'S E L E C T',
        icon: 'PROMOTION',
        sections,
      }),
    },
    {
      name: 'cta_url',
      buttonParamsJson: JSON.stringify({
        display_text: 'Owner',
        url: webLink,
      }),
    },
    {
      name: 'quick_reply',
      buttonParamsJson: JSON.stringify({
        display_text: 'Menu All',
        id: `${p}help`,
      }),
    },
  ];
}

export const dashboardSelectMenu = {
  id: 6,
  name: 'dashboardSelect',
  description: 'Select card — image header, dashboard footer, promotion-styled category picker in a bottom sheet',
  supportedMessages: ['interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const jid = m.from || m.key?.remoteJid || m.chat;
    const botName = menuData.botName || brand.name;
    const p = menuData.prefix || '.';
    const totalCommands = menuData.totalCommands ?? 0;

    // Username first, phone digits next — never the raw LID.
    const identity = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? jid : null);
    const number = identity?.number || null;
    const name = identity?.username || number || identity?.pushName || 'there';
    const tag = number ? `@${number}` : identity?.username ? `@${identity.username}` : 'there';

    const stats = db.getStats();
    const uptime = clockString(process.uptime());

    // Header banner: upload the shared crown art to WhatsApp's CDN. A plain
    // URL with hand-set media fields is rejected by clients, so this is the
    // only shape that renders — and the card still sends if it fails.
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
