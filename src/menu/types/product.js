import { baileysBridge } from '../../core/baileysBridge.js';
import { buildTextMenu } from '../formatter.js';
import { buildFakeProductQuote } from '../../lib/waUtils.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { CROWN_JPEG_THUMBNAIL } from '../crownThumbnail.js';
import brand from '../../../config/brand.js';
import { config } from '../../../config/index.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Offer overlay card — limited_time_offer banner + image header + action buttons',
  footer: 'Relax and live 🗽',
  offer: '🎁 Free Premium Access — Expires Soon',
  contactDeveloper: 'Contact Developer',
  systemStats: 'System Stats',
};

// Styled brand name only when running under the brand name.
const displayName = (name) => (name === brand.name && brand.display?.name ? brand.display.name : name);

// Menu 2 (product): offer-overlay card. Tiers: nativeFlow + offer banner,
// then image + externalAdReply, then plain text. Offer code/expiry and
// product-quote fields are proto data, not copy.
export const productMenu = {
  id: 2,
  name: 'product',
  description: TEXT.description,
  supportedMessages: ['interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const imgData = {
      buffer: CROWN_JPEG_THUMBNAIL,
      thumbBuffer: CROWN_JPEG_THUMBNAIL,
      mimetype: 'image/jpeg',
      source: 'crown',
    };

    const bodyText  = `` + buildTextMenu(menuData);
    const footerText = TEXT.footer;

    // Prefer the { url } form; buffer only for local images.
    const imagePayload = imgData.source?.startsWith('http')
      ? { url: imgData.source }
      : (imgData.buffer || undefined);

    const fakeProductQuote = buildFakeProductQuote({
      title: menuData.botName,
      description: brand.description || `${brand.name} by ${brand.creator}`,
      currencyCode: 'BTC',
      priceAmount1000: 100000000,
      businessOwnerJid: '0@s.whatsapp.net',
      jpegThumbnail: imgData.thumbBuffer || undefined,
    });

    // Tier 1: nativeFlow with offer overlay.
    try {
      return await baileysBridge.sendCtaCard(sock, m.from, {
        dim: true,
        text:      bodyText,
        footer:    footerText,
        image:     imagePayload,
        offerText:  TEXT.offer,
        offerUrl:   brand.contact?.link || 'https://wa.me/moonson3',
        offerCode:  'NEXORA-FREE',
        offerExpiry: Math.floor(Date.now() / 1000) + (7 * 24 * 60 * 60), // expires in 7 days
        buttons: [
          { text: `💬 ${toSmallcaps(TEXT.contactDeveloper)}`, url: brand.contact?.link || 'https://wa.me/moonson3' },
          { text: `🤖 ${toSmallcaps(TEXT.systemStats)}`,       id:   `${menuData.prefix}menu` },
          { text: `🎨 ${toSmallcaps(strings.menu.browseMenuStyles)}`, id: `${menuData.prefix}menulist` },
        ],
      }, { quoted: fakeProductQuote });
    } catch (err) {
      console.warn('[MENU product] Tier 1 (offer overlay) failed, trying image banner:', err.message);
    }

    // Tier 2: image with caption + externalAdReply.
    try {
      const adReply = {
        title:                 `✦ ${displayName(menuData.botName)} ✦`,
        body:                  `${fill(strings.menu.categoryCommands, { count: menuData.totalCommands })} • ${menuData.uptime} ${toSmallcaps(strings.menu.uptime)}`,
        sourceUrl:             brand.contact?.link || 'https://wa.me/moonson3',
        mediaType:             1,
        renderLargerThumbnail: true,
      };
      if (imgData.buffer) {
        adReply.thumbnail = imgData.thumbBuffer;
        return await sock.sendMessage(m.from, {
          image:       imgData.buffer,
          mimetype:    imgData.mimetype,
          caption:     bodyText,
          contextInfo: { externalAdReply: adReply },
        }, { quoted: fakeProductQuote });
      } else if (imgData.source?.startsWith('http')) {
        adReply.thumbnailUrl = imgData.source;

        adReply.originalImageUrl = imgData.source;
        return await sock.sendMessage(m.from, {
          image:       { url: imgData.source },
          caption:     bodyText,
          contextInfo: { externalAdReply: adReply },
        }, { quoted: fakeProductQuote });
      }
    } catch (err) {
      console.warn('[MENU product] Tier 2 (image banner) failed, falling back to text:', err.message);
    }

    // Tier 3: plain text + fake product quote + banner.
    const fallbackAdReply = {
      title:                 `✦ ${displayName(menuData.botName)} ✦`,
      body:                  `${fill(strings.menu.categoryCommands, { count: menuData.totalCommands })} • ${menuData.uptime}`,
      sourceUrl:             brand.contact?.link || 'https://wa.me/moonson3',
      mediaType:             1,
      renderLargerThumbnail: true,
      showAdAttribution:     false,
    };
    if (imgData.buffer) {
      fallbackAdReply.thumbnail = imgData.thumbBuffer;
    } else if (imgData.source?.startsWith('http')) {
      fallbackAdReply.thumbnailUrl = imgData.source;
      fallbackAdReply.originalImageUrl = imgData.source;
    }
    return await sock.sendMessage(m.from, {
      text:        bodyText,
      contextInfo: { externalAdReply: fallbackAdReply },
    }, { quoted: fakeProductQuote });
  },
};

export default productMenu;
