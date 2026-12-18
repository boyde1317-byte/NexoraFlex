// Do not use carouselMessage here: relay resolves even when the client cannot render it.
import brand from '../../../config/brand.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { sendHtmlCard } from '../../lib/htmlCard.js';
import { section, primitives } from '../../lib/genaiRich.js';
import { DEFAULT_PATHS } from '../../assets/defaultAssets.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Shows the bot owner\'s contact card.',
  role: 'Developer & Bot Owner',
  caption: '👑 *{botName} OWNER CARD*\n\n*{nameLabel}:* {creator}\n*{roleLabel}:* Developer & Bot Owner\n*{botLabel}:* {name}\n\n_Use the buttons below to call, chat, or copy the number._\n\n{signature}',
  cardTitle: '{botName} — Owner',
  chatOwner: '💬 Chat Owner',
  callOwner: 'Call Owner',
  chatWhatsApp: '💬 Chat on WhatsApp',
  copyNumber: '📋 Copy Number',
  aboutBot: 'ℹ️ About Bot',
  boxTitle: '👑 {botName} — OWNER CARD',
  boxName: '*{label}:* {creator}',
  boxRole: '*{label}:* Developer & Bot Owner',
  boxWhatsApp: '*{label}:* https://wa.me/moonson3',
  labels: { name: 'Name', role: 'Role', bot: 'Bot', whatsapp: 'WhatsApp' },
};

const OWNER_NUMBER = '233554213856';

function buildCaption() {
  return fill(TEXT.caption, {
    botName: brand.name.toUpperCase(), creator: brand.creator, name: brand.name,
    signature: brand.display?.signature || brand.signature,
    nameLabel: toSmallcaps(TEXT.labels.name), roleLabel: toSmallcaps(TEXT.labels.role),
    botLabel: toSmallcaps(TEXT.labels.bot),
  });
}

export default {
  name: 'owner',
  aliases: ['creator', 'developer'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';
    const caption = buildCaption();

    try {
      const card = await sendHtmlCard(sock, m.from, {
        sections: [
          section(primitives.product({
            title: fill(TEXT.cardTitle, { botName: brand.name }),
            brand: brand.creator,
            productUrl: brand.contact.link,
            imageUrl: DEFAULT_PATHS.menuBanner,
            additionalImages: [DEFAULT_PATHS.thumbnail],
            description: TEXT.role,
          })),
          section(primitives.metadataText(caption)),
          section(primitives.footerAction({ text: TEXT.chatOwner, url: brand.contact.link })),
        ],
        fallbackText: caption,
        submessages: [{ messageType: 2, messageText: caption }],
      });
      if (card?.ok) return card;
      console.warn('[owner] Tier 1 (product card) relay failed:', card?.error);
    } catch (err) {
      console.warn('[owner] Tier 1 (product card) threw:', err.message);
    }

    try {
      return await mixedCard(sock, m.from, {
        text: caption,
        footer: brand.signature,
      }, [
        { kind: 'call', label: TEXT.callOwner,       phone: `+${OWNER_NUMBER}` },
        { kind: 'url', label: TEXT.chatWhatsApp, url:   'https://wa.me/moonson3' },
        { kind: 'copy', label: TEXT.copyNumber,      value: OWNER_NUMBER },
        { kind: 'action', label: TEXT.aboutBot,        cmd:   `${p}about` },
      ], { quoted: m });
    } catch (err) {
      console.warn('[owner] Tier 2 (mixedCard) failed, plain text:', err.message);
    }

    return await sock.sendMessage(m.from, {
      text: asciiBuilder.box(fill(TEXT.boxTitle, { botName: brand.name.toUpperCase() }), [
        fill(TEXT.boxName, { label: toSmallcaps(TEXT.labels.name), creator: brand.creator }),
        fill(TEXT.boxRole, { label: toSmallcaps(TEXT.labels.role) }),
        fill(TEXT.boxWhatsApp, { label: toSmallcaps(TEXT.labels.whatsapp) }),
      ]),
    }, { quoted: m });
  }
};
