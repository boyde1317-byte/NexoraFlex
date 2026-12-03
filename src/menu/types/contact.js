import { baileysBridge } from '../../core/baileysBridge.js';
import { buildTextMenu } from '../formatter.js';
import { imageManager } from '../../images/imageManager.js';
import { buildFakeContactQuote } from '../../lib/waUtils.js';
import { config } from '../../../config/index.js';
import brand from '../../../config/brand.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { buildNavigationButton, buildPillButton, buildPillUrlButton, buildPillCopyButton, buildCtaReplyButton, buildCtaUrlButton, buildCtaCopyButton } from './buttonsCard.js';

// Display name: the styled brand name when the bot runs under the brand
// name, plain otherwise — a custom bot name stays exactly as configured.
const displayName = (name) => (name === brand.name && brand.display?.name ? brand.display.name : name);

/**
 * Contact Menu (id: 8) — rewritten for itsliaaa 0.3.18-final fork.
 *
 * ONE message: CTA interactive card (image header + body + buttons) quoted
 * inside a fake contactMessage so the reply bar shows a tappable vCard for the owner.
 *
 * Uses the fork's simple button format:
 *   { text, url }   → cta_url
 *   { text, id }    → quick_reply
 *   { text, copy }  → cta_copy
 *
 * The contact quote uses buildFakeContactQuote — Moonson-proven key shape
 * (0@s.whatsapp.net participant + status@broadcast remoteJid), AI attribution
 * carried in the vcard's waid. WA never looks up the original message in
 * chat history — no ghost thread.
 *
 * Image strategy:
 *   imgData.buffer is passed as `image:` on the Tier 1 nativeFlow card.
 *   If the buffer download failed, the raw URL is passed as { url }.
 *   Tier 2 falls back to an externalAdReply banner on a plain text message.
 *   Tier 3 is bare text with the contact badge.
 *
 * Tiers:
 *   1 → CTA card (image + buttons) + owner contact card in reply bar
 *   2 → text + externalAdReply banner + owner contact card in reply bar
 *   3 → guaranteed plain text + owner contact card in reply bar
 */
export const contactMenu = {
  id: 8,
  name: 'contact',
  description: 'CTA card with image header.',
  supportedMessages: ['interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const imgData = (await imageManager.getMenuImage(9).catch(() => null)) || {};

    const ownerNumber  = (config.owner[0] || '233554213856').replace(/[^0-9]/g, '');
    const ownerName    = menuData.ownerName || brand.creator || 'Monsoon';

    const menuText   = buildTextMenu(menuData);
    const footerText = `🪶 Wandering Lately?`;

    // Contact card in the reply bar — tappable vCard showing the owner's name.
    const contactQuote = buildFakeContactQuote({
      displayName: ownerName,
      phoneNumber: ownerNumber,
    });

    // Resolve image payload: prefer the { url } form — WA fetches it directly,
    // no local buffer download/re-upload round trip. Buffer is only a fallback
    // for local disk images that have no public URL.
    const imagePayload = imgData.source?.startsWith('http')
      ? { url: imgData.source }
      : (imgData.buffer || undefined);

    // ── Tier 1: CTA card (image + CTA rows) + contact badge ──────────
    try {
      return await baileysBridge.sendCtaCard(sock, m.from, {
        dim: true,
        body:       menuText,
        footer:     footerText,
        title: `Hey there!🌾 I\'m *\`nexora\`*, your friendly WhatsApp assistant.\n Scroll below and view my capabilities *↓*`,
        thumbnail:  imagePayload,
        buttons: [
          buildPillButton(` ${toSmallcaps('Command List')}`, `${menuData.prefix}menulist`),
          buildPillButton(` ${toSmallcaps('System Stats')}`, `${menuData.prefix}ping`),
          buildCtaReplyButton(`\u2630 ${toSmallcaps('All Commands')}`, `${menuData.prefix}help`),
        ],
      }, { quoted: contactQuote });
    } catch (err) {
      console.warn('[MENU contact] Tier 1 (nativeFlow + image + contact quote) failed, trying adReply:', err.message);
    }

    // ── Tier 2: text + externalAdReply banner + contact badge ─────────────
    try {
      const adReply = {
        title:                 `✦ ${displayName(menuData.botName)} ✦`,
        body:                  `${menuData.totalCommands} ${toSmallcaps('commands')} • ${toSmallcaps('Prefix')}: ${menuData.prefix}`,
        sourceUrl:             'https://wa.me/moonson3',
        mediaType:             1,
        renderLargerThumbnail: true,
      };
      if (imgData.buffer) {
        adReply.thumbnail = imgData.thumbBuffer;
      } else if (imgData.source?.startsWith('http')) {
        adReply.thumbnailUrl = imgData.source;

        adReply.originalImageUrl = imgData.source;
      }
      return await sock.sendMessage(m.from, {
        text:        menuText,
        contextInfo: { externalAdReply: adReply },
      }, { quoted: contactQuote });
    } catch (err) {
      console.warn('[MENU contact] Tier 2 (adReply + contact quote) failed, continuing to text:', err.message);
    }

    // ── Tier 3: guaranteed plain text + contact badge + banner ────────────
    const fallbackAdReply = {
      title:                 `✦ ${displayName(menuData.botName)} ✦`,
      body:                  `${menuData.totalCommands} ${toSmallcaps('commands')} • ${toSmallcaps('Prefix')}: ${menuData.prefix}`,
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
      text:        menuText,
      contextInfo: { externalAdReply: fallbackAdReply },
    }, { quoted: contactQuote });
  },
};

export default contactMenu;
