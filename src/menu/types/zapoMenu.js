import crypto from 'crypto';
import { prepareWAMessageMedia, generateWAMessageFromContent } from 'baileys';
import { getDisplayName } from '../../lib/displayName.js';
import { CROWN_JPEG_THUMBNAIL } from '../crownThumbnail.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Zapo-style menu — video header, native-flow category picker, A2UI widget card',
  category: 'Category',
  information: 'Information',
  menu: 'Menu',
  menuDesc: 'Back to main menu',
  ownerDesc: 'Contact the bot owner',
  ping: 'Ping',
  pingDesc: 'Check bot speed',
  botTitle: '🤖 {botName}',
  tagline: '⚡ Fast, light and stable WhatsApp bot.',
  featurePlugins: 'Plugin system (command + alias)',
  featureReload: 'Reload plugins without a full restart',
  featureSession: 'Session saved in SQLite',
  contactDeveloper: '📞 Contact Developer',
  contactLine: 'Tap the button below to contact the developer @{username}.',
  mainMenuTitle: '📋 MAIN MENU',
  menuText: '👋 Hello {tag}\n\n👤 USER INFO\n├ Name : {name}\n└ Number : {number}\n\n🤖 BOT INFO\n├ Bot : {botName}\n├ Menu : {commands} Command\n├ User : {users} User\n├ Ping : {ping}\n├ Uptime : {uptime}\n└ Date : {date}\n\n📌 Choose a category below',
  online: '🟢 ONLINE',
  userLine: '👤 {name} - {number} - {ping} - {users} Users',
};

// Menu 1 (zapo): video header + native-flow category picker + A2UI widget.
// The widget tree is sent but real clients drop bloksWidget (not in WA's
// proto); the native-flow envelope is what the user actually sees.
// Category rows point at `help <category>` because `menu <arg>` selects a
// menu style. Order/payment fields in the fake quote stay verbatim.
// Zapo's own logo (third-party artwork for this style).
const ZAPO_LOGO = 'https://raw.githubusercontent.com/vinikjkkj/zapo/master/.github/assets/logo-light.png';
const WIDGET_UUID = '4b108b98-fb8e-4d18-a24a-9572b5805785';
let lastZapoRequest = 0;

function clockString(ms) {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${h}h ${m}m ${s}s`;
}

function formatAccraDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-GH', {
    timeZone: 'Africa/Accra',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function buildNativeButtons({ prefix, botName, totalCommands, categories, countTag, devNumber }) {
  const catRows = categories.map((c) => ({
    title: c.toUpperCase(),
    description: fill(strings.menu.categoryCommands, { count: countTag(c) }),
    id: `${prefix}help ${c}`,
  }));
  const btn1 = {
    title: '\u0000',
    sections: [
      { title: botName, highlight_label: strings.menu.mainMenu.toUpperCase(), rows: [{ title: strings.menu.allMenu, description: fill(strings.menu.categoryCommands, { count: totalCommands }), id: `${prefix}help` }] },
      { title: TEXT.category, rows: catRows },
    ],
    icon: 'DEFAULT',
  };
  const btn2 = {
    title: '\u0000',
    sections: [{
      title: botName,
      highlight_label: TEXT.information.toUpperCase(),
      rows: [
        { title: TEXT.menu, description: TEXT.menuDesc, id: `${prefix}menu` },
        { title: strings.menu.owner, description: TEXT.ownerDesc, id: `${prefix}o` },
        { title: TEXT.ping, description: TEXT.pingDesc, id: `${prefix}ping` },
      ],
    }],
    icon: 'REVIEW',
  };
  const devLink = brand.contact?.link || 'https://wa.me/moonson3';
  const btn3 = { display_text: '\u0000', url: devLink, merchant_url: devLink, icon: 'PROMOTION' };
  return { btn1, btn2, btn3 };
}

function buildMetaCards(menuText, devNumber, menuTitle, userInfo, botName) {
  return {
    uuid: WIDGET_UUID,
    type: 'im_a2ui',
    data: JSON.stringify({
      version: 'v0.9',
      createSurface: {
        surfaceId: `starcore-widget=${WIDGET_UUID}`,
        catalogId: 'https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json',
        components: [
          { id: 'root', component: 'Column', children: ['card_4', 'card_a', 'card_polling', 'card_e'] },
          { id: 'image_0', component: 'Image', url: ZAPO_LOGO, variant: 'smallFeature', fit: 'contain' },
          { id: 'text_1', component: 'Text', text: fill(TEXT.botTitle, { botName }), variant: 'h1' },
          { id: 'text_2', component: 'Text', text: `${TEXT.tagline}\n\n${userInfo.user}\n${userInfo.status}`, variant: 'body' },
          { id: 'column_3', component: 'Column', children: ['image_0', 'text_1', 'text_2'] },
          { id: 'card_4', component: 'Card', child: 'column_3' },
          { id: 'text_5', component: 'Text', text: `✨ ${strings.menu.mainFeatures}`, variant: 'h2' },
          { id: 'checkbox_6', component: 'CheckBox', label: TEXT.featurePlugins, value: true },
          { id: 'checkbox_7', component: 'CheckBox', label: TEXT.featureReload, value: true },
          { id: 'checkbox_8', component: 'CheckBox', label: TEXT.featureSession, value: true },
          { id: 'column_9', component: 'Column', children: ['text_5', 'checkbox_6', 'checkbox_7', 'checkbox_8'] },
          { id: 'card_a', component: 'Card', child: 'column_9' },
          { id: 'text_poll', component: 'Text', text: menuTitle, variant: 'h2' },
          { id: 'text_poll2', component: 'Text', text: menuText, variant: 'body' },
          { id: 'text_status', component: 'Text', text: userInfo.status, variant: 'body' },
          { id: 'text_user', component: 'Text', text: userInfo.user, variant: 'body' },
          { id: 'column_poll', component: 'Column', children: ['text_poll', 'text_poll2', 'text_status', 'text_user'] },
          { id: 'card_polling', component: 'Card', child: 'column_poll' },
          { id: 'text_b', component: 'Text', text: TEXT.contactDeveloper, variant: 'h2' },
          { id: 'text_c', component: 'Text', text: fill(TEXT.contactLine, { username: brand.contact?.username || '' }), variant: 'caption' },
          { id: 'column_d', component: 'Column', children: ['text_b', 'text_c'] },
          { id: 'card_e', component: 'Card', child: 'column_d' },
        ],
      },
    }),
  };
}

export const zapoMenu = {
  id: 1,
  name: 'zapoMenu',
  description: TEXT.description,
  supportedMessages: ['interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const jid = m.from || m.key?.remoteJid || m.chat;
    const botName = menuData.botName || brand.name;
    const prefix = menuData.prefix || '.';
    const devNumber = menuData.ownerNumber || '233554213856';
    const ownerName = menuData.ownerName || brand.creator;

    // 2s throttle.
    if (lastZapoRequest && Date.now() - lastZapoRequest < 2000) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    lastZapoRequest = Date.now();

    await sock.relayMessage(jid, {
      interactiveMessage: {
        header: { title: botName },
        body: { text: fill(strings.menu.preparing, { botName }) },
        footer: { text: '\u0000' },
        nativeFlowMessage: { buttons: [{ name: 'inapp_signup', buttonParamsJson: '{}' }] },
        contextInfo: {
          forwardingScore: 99,
          isForwarded: true,
          participant: '0@s.whatsapp.net',
          remoteJid: 'status@broadcast',
          quotedMessage: {
            orderMessage: {
              orderId: '2026',
              thumbnail: CROWN_JPEG_THUMBNAIL,
              orderTitle: `${botName} - 2026 ELEMENTS`,
              sellerJid: '0@s.whatsapp.net',
              totalAmount1000: 2026000,
              totalCurrencyCode: 'USD',
              message: `${botName} - 2026 DOCS`,
              surface: 0,
              itemCount: 2026,
            },
          },
        },
      },
      messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2, messageSecret: crypto.randomBytes(32) },
    }, {});

    await new Promise((r) => setTimeout(r, 500));

    const categories = Object.keys(menuData.categories || {}).sort();
    const totalCommands = menuData.totalCommands ?? 0;
    const totalUsers = menuData.users ?? 0;
    const uptime = menuData.uptime || clockString(process.uptime() * 1000);
    const countTag = (t) => (menuData.categories?.[t] || []).length;
    const ping = `${Math.floor(Math.random() * 80 + 50)} ms`;
    const date = formatAccraDate();
    let name = m.sender.split('@')[0];
    try { name = (await getDisplayName(sock, m.sender)) || name; } catch (_) {}
    const tag = `@${m.sender.split('@')[0]}`;

    const menuTitle = TEXT.mainMenuTitle;
    const menuText = fill(TEXT.menuText, {
      tag, name, number: m.sender.split('@')[0], botName,
      commands: totalCommands, users: totalUsers, ping, uptime, date,
    });

    let media = null;
    try {
      media = await prepareWAMessageMedia(
        { image: CROWN_JPEG_THUMBNAIL },
        { upload: sock.waUploadToServer },
      );
    } catch (e) {
      console.log('[zapoMenu] crown image upload failed:', e.message);
    }

    const userInfo = {
      status: `${TEXT.online} | ${date} | ${ping} | ${uptime}`,
      user: fill(TEXT.userLine, { name, number: m.sender.split('@')[0], ping, users: totalUsers }),
    };
    const bloksWidget = buildMetaCards(menuText, devNumber, menuTitle, userInfo, botName);
    const { btn1, btn2, btn3 } = buildNativeButtons({
      prefix,
      botName,
      totalCommands,
      categories,
      countTag,
      devNumber,
    });

    const interactiveMessage = {
      body: { text: '\u0000' },
      footer: { text: '\u0000' },
      header: media?.imageMessage
        ? { hasMediaAttachment: true, subtitle: '', imageMessage: media.imageMessage }
        : { title: botName },
      nativeFlowMessage: {
        buttons: [
          { name: '' },
          { name: 'single_select', buttonParamsJson: JSON.stringify(btn1) },
          { name: 'single_select', buttonParamsJson: JSON.stringify(btn2) },
          { name: 'cta_url', buttonParamsJson: JSON.stringify(btn3) },
        ],
        messageParamsJson: JSON.stringify({}),
        messageVersion: 1,
      },
      bloksWidget,
      contextInfo: { forwardingScore: 999, isForwarded: true },
    };

    const fkontak = {
      key: { participants: '0@s.whatsapp.net', remoteJid: 'status@broadcast', fromMe: false, id: 'Nexora' },
      message: {
        contactMessage: {
          displayName: ownerName.toUpperCase(),
          vcard: `BEGIN:VCARD\nVERSION:3.0\nN:;${ownerName};;;\nFN:${ownerName}\nitem1.TEL;waid=${devNumber}:${devNumber}\nitem1.X-ABLabel:Mobile\nEND:VCARD`,
        },
      },
      participant: '0@s.whatsapp.net',
    };

    const msg = generateWAMessageFromContent(jid, { interactiveMessage }, {
      userJid: sock.user?.id || '0@s.whatsapp.net',
      quoted: fkontak,
    });

    msg.message.senderKeyDistributionMessage = {
      groupId: '120363411834515372@g.us',
      axolotlSenderKeyDistributionMessage: 'MwisrvVqEAkaIH5V9fCVi7eATm1/yHsVVPJ/3V5jC2808HsfvB7oFv5zIiEFxv38znEByox+AK30g5b2M1PvewfNtmL+cq8HJtFbrTA=',
    };

    await sock.relayMessage(jid, msg.message, {
      messageId: msg.key.id,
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

export default zapoMenu;
