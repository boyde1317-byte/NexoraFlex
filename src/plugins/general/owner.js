/**
 * owner.js — bot owner contact card.
 *
 * Sent via mixedCard (buttonsMessage) with a full button row
 * (call / chat / copy / quick_reply).
 *
 * Tier 1: the GenAI product card — hero image, owner name, brand line and a
 *         "Chat Owner" footer CTA. Same shape as a Meta AI shoppable item.
 * Tier 2: mixedCard (buttonsMessage — call/url/copy/quick_reply buttons).
 * Tier 2: guaranteed styled asciiBuilder box (no bare plain text).
 *
 * carouselMessage was previously tried as Tier 1 here but was removed —
 * relayMessage resolves fine even when the recipient's client can't
 * render carouselMessage, so the try/catch fallback never actually
 * caught the real-world failure (users saw "your version of WhatsApp
 * doesn't support it").
 *
 * Owner number is intentionally hardcoded per product requirement — this is
 * a fixed contact card, not a per-deployment config value.
 */
import brand from '../../../config/brand.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { sendHtmlCard } from '../../lib/htmlCard.js';
import { section, primitives } from '../../lib/genaiRich.js';
import { DEFAULT_PATHS } from '../../assets/defaultAssets.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { toSmallcaps } from '../../lib/smallcaps.js';

const OWNER_NUMBER = '233554213856';

function buildCaption() {
  return (
    `👑 *${brand.name.toUpperCase()} OWNER CARD*\n\n` +
    `*${toSmallcaps('Name')}:* ${brand.creator}\n` +
    `*${toSmallcaps('Role')}:* Developer & Bot Owner\n` +
    `*${toSmallcaps('Bot')}:* ${brand.name}\n\n` +
    `_Use the buttons below to call, chat, or copy the number._\n\n` +
    `${brand.display?.signature || brand.signature}`
  );
}

export default {
  name: 'owner',
  aliases: ['creator', 'developer'],
  category: 'general',
  description: "Shows the bot owner's contact card.",
  cooldown: 3000,
  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';
    const caption = buildCaption();


    // NOTE: carouselMessage (baileysBridge.sendCarousel) is NOT used here —
    // relayMessage resolves successfully even when the recipient's WA client
    // can't render carouselMessage, so a try/catch around sendCarousel never
    // actually catches the failure (it shows up as "your version of
    // WhatsApp doesn't support it" on their screen). mixedCard
    // (buttonsMessage-based) is the reliable path.

    // ── Tier 1: product card (hero image + CTA) ─────────────────────────────
    // This is the card the capture shows: GenAIProductItemCardPrimitive for the
    // image/title/brand, GenAIMetadataTextPrimitive for the body, and a
    // GenAIFooterActionPrimitive for the tap-through. Clients that cannot paint
    // the primitive fall back to `fallbackText` on their own.
    try {
      const card = await sendHtmlCard(sock, m.from, {
        sections: [
          section(primitives.product({
            title: `${brand.name} — Owner`,
            brand: brand.creator,
            productUrl: brand.contact.link,
            imageUrl: DEFAULT_PATHS.menuBanner,
            additionalImages: [DEFAULT_PATHS.thumbnail],
            description: 'Developer & Bot Owner',
          })),
          section(primitives.metadataText(caption)),
          section(primitives.footerAction({ text: '💬 Chat Owner', url: brand.contact.link })),
        ],
        fallbackText: caption,
        submessages: [{ messageType: 2, messageText: caption }],
      });
      if (card?.ok) return card;
      console.warn('[owner] Tier 1 (product card) relay failed:', card?.error);
    } catch (err) {
      console.warn('[owner] Tier 1 (product card) threw:', err.message);
    }

    // ── Tier 2: mixedCard (buttonsMessage — same buttons, reliable) ──────────
    try {
      return await mixedCard(sock, m.from, {
        text: caption,
        footer: brand.signature,
      }, [
        { kind: 'call',   label: 'Call Owner',       phone: `+${OWNER_NUMBER}` },
        { kind: 'url',    label: '💬 Chat on WhatsApp', url:   'https://wa.me/moonson3' },
        { kind: 'copy',   label: '📋 Copy Number',      value: OWNER_NUMBER },
        { kind: 'action', label: 'ℹ️ About Bot',        cmd:   `${p}about` },
      ], { quoted: m });
    } catch (err) {
      console.warn('[owner] Tier 2 (mixedCard) failed, plain text:', err.message);
    }

    // ── Tier 3: guaranteed styled fallback (still not bare plain text) ──────
    return await sock.sendMessage(m.from, {
      text: asciiBuilder.box(`👑 ${brand.name.toUpperCase()} — OWNER CARD`, [
        `*${toSmallcaps('Name')}:* ${brand.creator}`,
        `*${toSmallcaps('Role')}:* Developer & Bot Owner`,
        `*${toSmallcaps('WhatsApp')}:* https://wa.me/moonson3`,
      ]),
    }, { quoted: m });
  }
};
