/**
 * Sheet Offer Menu (id: 22).
 *
 * A compact interactive menu that combines the Galaxy-compatible message bar
 * with a native category picker. The copy stays in the dim footer, the body is
 * a zero-width carrier, and the picker plus CTA URL live in the bottom sheet.
 */
import { generateWAMessageContent, generateWAMessageFromContent } from 'baileys';
import brand from '../../../config/brand.js';
import owner from '../../../config/owner.js';
import { BAR_ZWSP, buildGalaxyBar } from '../../lib/galaxyBar.js';
import { getChannelPill } from '../../lib/menuContext.js';

const CHANNEL_URL = 'https://whatsapp.com/channel/0029Vb7eSHf42Dcmdd3XA326';
const ROWS_PER_SECTION = 10;
const DIM_BODY = BAR_ZWSP;

const displayName = (name) => (name === brand.name && brand.display?.name ? brand.display.name : name);

const fancy = (value) => {
  const upper = Array.from('𝐀𝐁𝐂𝐃𝐄𝐅𝐆𝐇𝐈𝐉𝐊𝐋𝐌𝐍𝐎𝐏𝐐𝐑𝐒𝐓𝐔𝐕𝐖𝐗𝐘𝐙');
  const lower = Array.from('𝐚𝐛𝐜𝐝𝐞𝐟𝐠𝐡𝐢𝐣𝐤𝐥𝐦𝐧𝐨𝐩𝐪𝐫𝐬𝐭𝐮𝐯𝐰𝐱𝐲𝐳');
  return Array.from(String(value)).map((char) => {
    const upperIndex = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(char);
    if (upperIndex >= 0) return upper[upperIndex];
    const lowerIndex = 'abcdefghijklmnopqrstuvwxyz'.indexOf(char);
    return lowerIndex >= 0 ? lower[lowerIndex] : char;
  }).join('');
};

const rankSections = (categories = {}) => Object.entries(categories)
  .map(([name, commands]) => ({ name, count: Array.isArray(commands) ? commands.length : 0 }))
  .filter((section) => section.count > 0)
  .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

const ctaUrl = (displayText, url) => ({
  name: 'cta_url',
  buttonParamsJson: JSON.stringify({
    display_text: displayText,
    url,
    landing_page_url: url,
    webview_interaction: true,
    payment_link_preview: false,
    webview_presentation: null,
  }),
});

const buildOfferBar = () => buildGalaxyBar({
  limited_time_offer: {
    text: `⟅̊ ▾⿻ ${fancy(brand.name)} ⿻ ▾ ⟆̊`,
    url: CHANNEL_URL,
    copy_code: '( 𖥂 ) - N E X O R A ',
    expiration_time: Date.now() * 999,
  },
  bottom_sheet: {
    in_thread_buttons_limit: 0,
    divider_indices: [2, 3, 4, 5, 6, 999],
    list_title: `⭑༑ ${fancy(brand.name)} ༑̴⭑̤`,
    button_title: ' ',
  },
  tap_target_configuration: {
    title: ` ${fancy(brand.name)} `,
    description: 'Tap the buttons below to explore every command',
    canonical_url: CHANNEL_URL,
    domain: 'whatsapp.com',
    button_index: 0,
  },
});

export const sheetOfferMenu = {
  id: 22,
  name: 'sheetOfferMenu',
  description: 'Dim image-header menu with a bottom-sheet category picker and offer overlay',
  supportedMessages: ['interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const jid = m.from || m.key?.remoteJid || m.chat;
    const prefix = menuData.prefix || '.';
    const botName = displayName(menuData.botName || brand.name);
    const sections = rankSections(menuData.categories);
    const pill = getChannelPill();

    let header = { hasMediaAttachment: false };
    try {
      const { imageManager } = await import('../../images/imageManager.js');
      const image = await imageManager.getMenuImage(19);
      if (image?.source?.startsWith?.('http')) {
        const media = await generateWAMessageContent(
          { image: { url: image.source } },
          { upload: sock.waUploadToServer }
        );
        header = { hasMediaAttachment: true, imageMessage: media.imageMessage };
      }
    } catch {
      header = { hasMediaAttachment: false };
    }

    const pickerSections = [];
    for (let i = 0; i < sections.length; i += ROWS_PER_SECTION) {
      pickerSections.push({
        title: i === 0 ? botName : `${botName} (cont.)`,
        rows: sections.slice(i, i + ROWS_PER_SECTION).map((section, index) => ({
          title: `${String(i + index + 1).padStart(2, '0')} ${section.name}`,
          description: `${section.count} to explore`,
          id: `${prefix}help ${section.name}`,
        })),
      });
    }

    if (!pickerSections.length) {
      pickerSections.push({
        title: botName,
        rows: [{ title: 'Help', description: 'Browse available commands', id: `${prefix}help` }],
      });
    }

    const buttons = [
      {
        name: 'single_select',
        buttonParamsJson: JSON.stringify({
          icon: 'DOCUMENT',
          title: 'Browse categories',
          sections: pickerSections,
          has_multiple_buttons: true,
        }),
      },
      ctaUrl('Open Nexora channel', CHANNEL_URL),
    ];

    const interactiveMessage = {
      header,
      body: { text: DIM_BODY },
      ...(pill ? { contextInfo: pill } : {}),
      footer: {
        text: [
          botName,
          'Your commands, neatly organized.',
          `Made by ${owner.creator || brand.creator}`,
          'Tap Browse categories to get started.',
        ].join('\n\n'),
      },
      nativeFlowMessage: {
        messageParamsJson: buildOfferBar(),
        buttons,
        messageVersion: 1,
      },
    };

    const generated = generateWAMessageFromContent(
      jid,
      { viewOnceMessage: { message: { interactiveMessage } } },
      { ...(sock.user?.id ? { userJid: sock.user.id } : {}) }
    );
    await sock.relayMessage(jid, generated.message, { messageId: generated.key.id });
    return true;
  },
};

export default sheetOfferMenu;
