// Header image must be uploaded WhatsApp media (prepareWAMessageMedia); a CDN URL is rejected.
import crypto from 'node:crypto';
import { resolveDisplayIdentity } from '../../lib/identity.js';
import { prepareWAMessageMedia } from 'baileys';
import { CROWN_JPEG_THUMBNAIL } from '../../menu/crownThumbnail.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Interactive menu with header image and category picker.',
  there: 'there',
  footer: '{greeting}, *{name}!*\n\n╭┈┈⬡「 *BOT INFO* 」\n┃ ✧ NAME     : {botName}\n┃ ✧ VERSION  : v{version}\n┃ ✧ UPTIME   : {uptime}h\n┃ ✧ MODE     : PUBLIC\n┃ ✧ COMMANDS : {total}\n╰┈┈┈┈┈┈┈┈⬡\n\n╭┈┈⬡「 *USER INFO* 」\n┃ ✧ NAME   : {name}\n┃ ✧ ACCESS  :  USER\n┃ ✧ LIMIT  :  UNLIMITED\n╰┈┈┈┈┈┈┈┈⬡\n\n╭┈┈⬡「 *MENU LIST* 」\n┃ ✧ AI MENU\n┃ ✧ DOWNLOADER MENU\n┃ ✧ STICKER MENU\n┃ ✧ TOOLS MENU\n┃ ✧ GAME MENU\n┃ ✧ GROUP MENU\n┃ ✧ OWNER MENU\n╰┈┈┈┈⬡',
  menuButton: 'MENU',
  categoryTitle: 'CATEGORY',
  highlight: '{botName} MENU',
  infoButton: 'INFO',
  informationTitle: 'INFORMATION',
  copyCode: 'Dev {creator} | {botName}',
  orderMessage: '© {botName} | Dev {creator}',
  categories: [
    ['AI', 'AI features'], ['DOWNLOADER', 'Downloader menu'], ['STICKER', 'Sticker maker'],
    ['TOOLS', 'Tools menu'], ['GAME', 'Game menu'], ['GROUP', 'Group menu'], ['OWNER', 'Owner menu'],
  ],
  infoRows: ['PING', 'OWNER', 'CRM'],
};

const OWNER_NUMBER = '233554213856';

export default {
  name: 'menu2',
  aliases: ['help2'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, client, prefix }) => {
    const p = prefix || '.';
    const id = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null);
    const name = id.username || id.number || id.pushName || TEXT.there;
    const total = client?.commands?.size ?? 0;
    const hour = new Date().getHours();
    const greeting = hour < 12 ? strings.menu.greetingMorning
      : hour < 17 ? strings.menu.greetingAfternoon : strings.menu.greetingEvening;
    const footerText = fill(TEXT.footer, {
      greeting, name, botName: brand.name, version: brand.version,
      uptime: (process.uptime() / 3600).toFixed(1), total,
    });

    let headerImage = null;
    try {
      ({ imageMessage: headerImage } = await prepareWAMessageMedia(
        { image: CROWN_JPEG_THUMBNAIL },
        { upload: sock.waUploadToServer },
      ));
    } catch (_) { headerImage = null; }

    await sock.relayMessage(m.from, {
      senderKeyDistributionMessage: {
        groupId: m.from,
        axolotlSenderKeyDistributionMessage: crypto.randomBytes(32).toString('base64'),
      },
      interactiveMessage: {
        ...(headerImage ? { header: { imageMessage: headerImage, hasMediaAttachment: true } } : {}),
        body: { text: '' },
        footer: { text: footerText },
        nativeFlowMessage: {
          buttons: [
            { name: '', buttonParamsJson: JSON.stringify({}) },
            {
              name: 'single_select',
              buttonParamsJson: JSON.stringify({
                icon: 'DOCUMENT',
                title: TEXT.menuButton,
                sections: [
                  {
                    title: TEXT.categoryTitle,
                    highlight_label: fill(TEXT.highlight, { botName: brand.name.split(' ')[0] }),
                    rows: [
                      { title: TEXT.categories[0][0], description: TEXT.categories[0][1], id: `${p}help ai` },
                      { title: TEXT.categories[1][0], description: TEXT.categories[1][1], id: `${p}help downloader` },
                      { title: TEXT.categories[2][0], description: TEXT.categories[2][1], id: `${p}help sticker` },
                      { title: TEXT.categories[3][0], description: TEXT.categories[3][1], id: `${p}help tools` },
                      { title: TEXT.categories[4][0], description: TEXT.categories[4][1], id: `${p}help game` },
                      { title: TEXT.categories[5][0], description: TEXT.categories[5][1], id: `${p}help group` },
                      { title: TEXT.categories[6][0], description: TEXT.categories[6][1], id: `${p}help owner` },
                    ],
                  },
                ],
              }),
            },
            {
              name: 'single_select',
              buttonParamsJson: JSON.stringify({
                icon: 'REVIEW',
                title: TEXT.infoButton,
                sections: [{
                  title: TEXT.informationTitle,
                  highlight_label: TEXT.informationTitle,
                  rows: [
                    { title: TEXT.infoRows[0], id: `${p}ping` },
                    { title: TEXT.infoRows[1], id: `${p}owner` },
                    { title: TEXT.infoRows[2], id: `${p}crm` },
                  ],
                }],
              }),
            },
          ],
          messageParamsJson: JSON.stringify({
            limited_time_offer: {
              text: brand.name,
              url: 'https://wa.me/moonson3',
              copy_code: fill(TEXT.copyCode, { creator: brand.creator.toUpperCase(), botName: brand.name }),
              expiration_time: Date.now() + 3600000,
            },
          }),
        },
        contextInfo: {
          participant: '0@s.whatsapp.net',
          quotedMessage: {
            orderMessage: {
              orderId: '1788164536288',
              thumbnail: Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBxMTEhUTExMWFhUXGBcYGBgYGBgYGBgYGBgYGBgYHSggGBolGxUYITEhJSkrLi4uGB8zODMtNygtLisBCgoKDg0OGxAQGy0lICUtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLf/AABEIALcBFAMBIgACEQEDEQH/xAAbAAEAAgMBAQAAAAAAAAAAAAAABQYBBAcDAv/EADgQAAIBAwMCBAMFBQYEBwAAAAECEQADITEEEkEFIlFhBhMxgZGhBxMyQqHwB0JSocHR8AcVM2JygpKiwtLxQ3PC/8QAGQEAAwEBAQAAAAAAAAAAAAAAAQIDBAAF/8QAHREAAgICAwEBAAAAAAAAAAAAAQIAAxESITEyQVH/2gAMAwEAAhEDEQA/APNREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREH//2Q==', 'base64'),
              itemCount: 2026,
              status: 0,
              surface: 0,
              message: fill(TEXT.orderMessage, { botName: brand.name, creator: brand.creator.toUpperCase() }),
              orderTitle: '',
              sellerJid: '0@s.whatsapp.net',
              totalAmount1000: 0,
              totalCurrencyCode: 'USD',
            },
          },
          remoteJid: 'status@broadcast',
          forwardingScore: 0,
          isForwarded: false,
        },
      },
    }, {
      additionalNodes: [
        {
          tag: 'biz',
          attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: '1710184201' },
          content: [
            { tag: 'engagement', attrs: { customer_service_state: 'open', conversation_state: 'open' } },
            { tag: 'interactive', attrs: { type: 'native_flow', v: '1' }, content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }] },
          ],
        },
      ],
    });
  },
};
