import { baileysBridge } from '../../core/baileysBridge.js';
import { buildTextMenu } from '../formatter.js';
import { buildFakeProductQuote } from '../../lib/waUtils.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { CROWN_JPEG_THUMBNAIL } from '../crownThumbnail.js';
import brand from '../../../config/brand.js';
import { config } from '../../../config/index.js';

// Display name: the styled brand name when the bot runs under the brand
// name, plain otherwise — a custom bot name stays exactly as configured.
const displayName = (name) => (name === brand.name && brand.display?.name ? brand.display.name : name);

/**
 * Product / Offer Overlay Menu (id: 2) — rewritten for itsliaaa 0.3.18-final fork.
 *
 * NOTE: was previously id 5, which collided with the old buttonsCard style (also id 5).
 * Renumbered to 2 after the retained styles were compacted —
 * `.menu 5` and `.menulist`'s id column were pointing to different menus
 * depending on module registration order.
 *
 * Uses the fork's `offerText` API to attach a limited_time_offer banner to the
 * top of an interactive card. This is the proper offer overlay mechanism — it
 * creates a standout promotional strip (title text + optional URL / copy code)
 * above the card body, entirely within the WA nativeFlow spec.
 *
 * offerText    → text shown on the offer banner
 * offerUrl     → tappable URL on the banner
 * offerCode    → copyable promo code on the banner
 * offerExpiry  → Unix timestamp (seconds) for the offer's expiration countdown
 *
 * Tiers:
 *   1 → nativeFlow + offerText overlay (image header + offer banner + buttons), quoted by product card
 *   2 → image with caption + externalAdReply (offer banner unsupported on client), quoted by product card
 *   3 → guaranteed plain text, quoted by product card
 */
export const productMenu = {
  id: 2,
  name: 'product',
  description: 'Offer overlay card — limited_time_offer banner + image header + action buttons',
  supportedMessages: ['interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const imgData = {
      buffer: CROWN_JPEG_THUMBNAIL,
      thumbBuffer: CROWN_JPEG_THUMBNAIL,
      mimetype: 'image/jpeg',
      source: 'crown',
    };

    const bodyText  = `` + buildTextMenu(menuData);
    const footerText = `Relax And Live 🗽`;

    // Resolve image payload: prefer the { url } form — WA fetches it directly,
    // no local buffer download/re-upload round trip. Buffer is only a fallback
    // for local disk images that have no public URL.
    const imagePayload = imgData.source?.startsWith('http')
      ? { url: imgData.source }
      : (imgData.buffer || undefined);

    // Product card in the reply bar — same catalog-quote shape as the old buttonsCard.
    // Built once, quoted by every tier.
    const fakeProductQuote = buildFakeProductQuote({
      title: menuData.botName,
      description: brand.description || `${brand.name} by ${brand.creator}`,
      currencyCode: 'BTC',
      priceAmount1000: 100000000,
      businessOwnerJid: '0@s.whatsapp.net',
      jpegThumbnail: imgData.thumbBuffer || undefined,
    });

    // ── Tier 1: nativeFlow with offer overlay ─────────────────────────────
    // offerText injects a limited_time_offer object into messageParamsJson, which
    // renders as a highlighted offer banner at the top of the interactive card.
    try {
      return await baileysBridge.sendCtaCard(sock, m.from, {
        dim: true,
        text:      bodyText,
        footer:    footerText,
        image:     imagePayload,
        offerText:  '🎁 Free Premium Access — Expires Soon',
        offerUrl:   'https://wa.me/moonson3',
        offerCode:  'NEXORA-FREE',
        offerExpiry: Math.floor(Date.now() / 1000) + (7 * 24 * 60 * 60), // expires in 7 days
        buttons: [
          { text: `💬 ${toSmallcaps('Contact Developer')}`, url:  'https://wa.me/moonson3' },
          { text: `📎 ${toSmallcaps('Copy Prefix')}`,       copy: menuData.prefix },
          { text: `🤖 ${toSmallcaps('System Stats')}`,       id:   `${menuData.prefix}menu aiDynamic` },
          { text: `🎨 ${toSmallcaps('Browse Menu Styles')}`, id:   `${menuData.prefix}menulist` },
        ],
      }, { quoted: fakeProductQuote });
    } catch (err) {
      console.warn('[MENU product] Tier 1 (offer overlay) failed, trying image banner:', err.message);
    }

    // ── Tier 2: image with caption + externalAdReply ──────────────────────
    try {
      const adReply = {
        title:                 `✦ ${displayName(menuData.botName)} ✦`,
        body:                  `${menuData.totalCommands} ${toSmallcaps('commands')} • ${menuData.uptime} ${toSmallcaps('uptime')}`,
        sourceUrl:             'https://wa.me/moonson3',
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

    // ── Tier 3: guaranteed plain text + fake product quote + banner ─────────
    const fallbackAdReply = {
      title:                 `✦ ${displayName(menuData.botName)} ✦`,
      body:                  `${menuData.totalCommands} ${toSmallcaps('commands')} • ${menuData.uptime}`,
      sourceUrl:             'https://wa.me/moonson3',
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
