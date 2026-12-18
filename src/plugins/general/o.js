import { AIRich } from '../../lib/NIXCODE.js';
import { baileysBridge } from '../../core/baileysBridge.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Shows the owner rights and contact details card.',
  rights: '## {botName} • OWNER RIGHTS\n\n**Developer:** {creator}\n**Contact:** wa.me/moonson3\n**Rights:** All rights reserved',
  profileTitle: '{botName} • OWNER PROFILE',
  entitySubtitle: 'Developer: {creator}',
  copyright: '© {botName}',
  footer: '© {botName} • {creator}',
  descriptionText: 'Name: {creator}\nWhatsApp: wa.me/moonson3\nBot: {botName}\nRights: All rights reserved',
  detailsTitle: '{botName} • OWNER DETAILS',
  body: '## Owner information\n\n{description}',
  location: 'NexoraFlex',
  moreInfo: 'More Owner Info',
  meetingType: 'Info',
  rightsTitle: '{botName} • OWNER RIGHTS',
  addToCalendar: 'Add to Calendar',
  ownerWord: 'Owner',
  openProject: 'Open Project',
  notSupported: '{botName} © 2026',
  readMore: 'Read More',
  projectButton: 'NexoraFlex Project',
};

const OWNER_NUMBER = '233554213856';
const OWNER_URL = 'https://wa.me/moonson3';
const CHANNEL_URL = 'https://github.com/boyde1317-byte/nexoraflex';

export default {
  name: 'o',
  aliases: ['boos'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ sock, m }) => {
    const displayName = brand.display?.name || brand.name;
    const creator = brand.display?.creator || brand.creator;
    const rights = fill(TEXT.rights, { botName: displayName, creator });

    await new AIRich(sock)
      .setTitle(fill(TEXT.profileTitle, { botName: brand.name }))
      .addImage(ASSET_URLS.thumbnail)
      .addEntity({
        title: displayName,
        subtitle: fill(TEXT.entitySubtitle, { creator }),
        secondary: fill(TEXT.copyright, { botName: brand.name }),
        id: OWNER_NUMBER,
        imageUrl: ASSET_URLS.thumbnail,
      })
      .addText(rights)
      .setFooter(fill(TEXT.footer, { botName: brand.name, creator }))
      .send(m.from, { quoted: m });

    const description = fill(TEXT.descriptionText, { creator, botName: brand.name });
    await baileysBridge.sendInteractive(sock, m.from, {
      header: { title: fill(TEXT.detailsTitle, { botName: brand.name }) },
      body: fill(TEXT.body, { description }),
      footer: fill(TEXT.footer, { botName: brand.name, creator }),
      contextInfo: { mentionedJid: [`${OWNER_NUMBER}@s.whatsapp.net`] },
      buttons: [
        {
          name: 'booking_confirmation',
          params: {
            start_datetime: new Date().toISOString(),
            end_datetime: new Date(Date.now() + 600000).toISOString(),
            location: TEXT.location,
            booking_url: OWNER_URL,
            phone_number: `+${OWNER_NUMBER}`,
            booking_management_url: CHANNEL_URL,
            description,
            display_text: TEXT.moreInfo,
            display_content: {
              display_language: 'en',
              display_meeting_type: TEXT.meetingType,
              display_bottom_sheet_header: fill(TEXT.rightsTitle, { botName: brand.name }),
              display_add_to_calendar_cta_text: TEXT.addToCalendar,
              display_view_on_maps_cta_text: TEXT.ownerWord,
              display_manage_booking_cta_text: TEXT.openProject,
              display_manage_booking_not_supported_text: fill(TEXT.notSupported, { botName: brand.name }),
              display_read_more: TEXT.readMore,
            },
          },
        },
        {
          name: 'cta_url',
          params: { display_text: TEXT.projectButton, url: CHANNEL_URL },
        },
      ],
    }, { quoted: m });
  },
};
