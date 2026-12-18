import crypto from 'crypto';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Show the owner card.',
  entitySubtitle: 'Developer: {creator}',
  secondary: '© 2026 {botName}',
  rights: '*乂  {botName}  ◦  RIGHTS*\n\n*© 2026 {botName}*\n*👤 Developer:* {creator}\n*💬 WhatsApp:* wa.me/moonson3\n*🌍 Country:* Ghana\n*⚡ All Rights Reserved*',
  poweredBy: '© Powered by {botName} | {creator} - @moonson3',
  submessage: '{botName} by {creator} - @moonson3',
  detailsTitle: 'OWNER   ◦   DETAILS',
  info: '*乂  OWNER     ◦     INFO*\n\n✧ Tag : \n      ◦ {mention} 🇬🇭\n\n✧ Rights : \n      ◦ © 2026 {botName}\n      ◦ Developer {creator}\n      ◦ All Rights Reserved',
  footer: '© 2026 {botName} • {creator} • @moonson3',
  country: 'Ghana',
  bookingDescription: '*◦ 👤 Name  :*  {creator}\n*◦ 💬 WhatsApp :*  wa.me/moonson3\n*◦ 🤖 Bot  :*  {botName}\n*◦ ⚡ Rights  :*  © 2026 All Rights Reserved',
  moreInfo: 'More Owner Info',
  meetingType: 'Info',
  sheetHeader: '々   {botName} RIGHTS   々',
  calendar: 'CALENDAR',
  ownerWord: 'OWNER',
  chat: 'Chat',
  notSupported: '{botName} © 2026',
  readMore: 'READ MORE',
  chatWhatsApp: 'Chat on WhatsApp',
  fallback: '*乂  {botName}  ◦  OWNER*\n\n👤 Developer: {creator}\n💬 WhatsApp: wa.me/moonson3\n🌍 Country: Ghana\n© 2026 {botName} — All Rights Reserved',
};

const DEV_PHONE = '233554213856';
const WA_URL = 'https://wa.me/moonson3';

export default {
  name: 'o2',
  aliases: [],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock }) => {
    await sock.sendMessage(m.from, { react: { text: '⌛', key: m.key } }).catch(() => {});

    try {
      const entityPayload = {
        response_id: `nexora-owner-card-${crypto.randomUUID()}`,
        sections: [
          {
            view_model: {
              primitive: {
                media: { url: ASSET_URLS.menuBanner, mime_type: 'image/jpeg', width: 16, height: 9 },
                imagine_type: 'IMAGE',
                status: { status: 'READY' },
                __typename: 'GenAIImagePrimitive',
              },
              __typename: 'GenAISingleLayoutViewModel',
            },
          },
          {
            view_model: {
              primitive: {
                __typename: 'GenAICompactEntityPrimitive',
                title: brand.name,
                subtitle: fill(TEXT.entitySubtitle, { creator: brand.creator.toUpperCase() }),
                secondary_subtitle: fill(TEXT.secondary, { botName: brand.name }),
                entity_id: DEV_PHONE,
                entity_url: WA_URL,
                entity_type: 'PAGE',
                action_type: 'FOLLOW',
                is_verified: true,
                image: { url: ASSET_URLS.thumbnail, url_fallback: ASSET_URLS.thumbnail },
              },
              __typename: 'GenAISingleLayoutViewModel',
            },
          },
          {
            view_model: {
              primitive: {
                text: fill(TEXT.rights, { botName: brand.name, creator: brand.creator.toUpperCase() }),
                __typename: 'GenAIMarkdownTextUXPrimitive',
              },
              __typename: 'GenAISingleLayoutViewModel',
            },
          },
          {
            view_model: {
              primitive: {
                text: fill(TEXT.poweredBy, { botName: brand.name, creator: brand.creator.toUpperCase() }),
                __typename: 'GenAIMetadataTextPrimitive',
              },
              __typename: 'GenAISingleLayoutViewModel',
            },
          },
        ],
      };

      await sock.relayMessage(m.from, {
        messageContextInfo: { messageSecret: crypto.randomBytes(32) },
        botForwardedMessage: {
          message: {
            richResponseMessage: {
              submessages: [{ messageType: 2, messageText: fill(TEXT.submessage, { botName: brand.name, creator: brand.creator.toUpperCase() }) }],
              messageType: 1,
              unifiedResponse: { data: Buffer.from(JSON.stringify(entityPayload)).toString('base64') },
              contextInfo: { forwardingScore: 2, isForwarded: true, forwardOrigin: 4 },
            },
          },
        },
      }, {});

      await sock.relayMessage(m.from, {
        messageContextInfo: { messageSecret: crypto.randomBytes(32) },
        interactiveMessage: {
          header: { title: TEXT.detailsTitle, hasMediaAttachment: false },
          body: {
            text: fill(TEXT.info, { mention: '@' + DEV_PHONE, botName: brand.name, creator: brand.creator.toUpperCase() }),
          },
          footer: { text: fill(TEXT.footer, { botName: brand.name, creator: brand.creator.toUpperCase() }) },
          nativeFlowMessage: {
            buttons: [
              {
                name: 'booking_confirmation',
                buttonParamsJson: JSON.stringify({
                  icon: 'default',
                  start_datetime: '2026-06-10T10:37:10.967Z',
                  end_datetime: '2026-06-10T10:47:10.967Z',
                  location: TEXT.country,
                  booking_url: WA_URL,
                  phone_number: `+${DEV_PHONE}`,
                  description: fill(TEXT.bookingDescription, { creator: brand.creator.toUpperCase(), botName: brand.name }),
                  display_text: TEXT.moreInfo,
                  display_content: {
                    display_language: 'En',
                    display_meeting_type: TEXT.meetingType,
                    display_bottom_sheet_header: fill(TEXT.sheetHeader, { botName: brand.name }),
                    display_add_to_calendar_cta_text: TEXT.calendar,
                    display_view_on_maps_cta_text: TEXT.ownerWord,
                    display_manage_booking_cta_text: TEXT.chat,
                    display_manage_booking_not_supported_text: fill(TEXT.notSupported, { botName: brand.name }),
                    display_read_more: TEXT.readMore,
                  },
                }),
              },
              {
                name: 'cta_url',
                buttonParamsJson: JSON.stringify({
                  display_text: TEXT.chatWhatsApp,
                  url: WA_URL,
                }),
              },
            ],
            messageParamsJson: '',
          },
          contextInfo: { mentionedJid: [`${DEV_PHONE}@s.whatsapp.net`] },
        },
      }, {});

      await sock.sendMessage(m.from, { react: { text: '✅', key: m.key } }).catch(() => {});
    } catch (err) {
      console.warn('[o2] owner card relay failed, plain fallback:', err.message);
      await sock.sendMessage(m.from, { react: { text: '❌', key: m.key } }).catch(() => {});
      await m.reply(fill(TEXT.fallback, { botName: brand.name, creator: brand.creator.toUpperCase() }));
    }
  },
};
