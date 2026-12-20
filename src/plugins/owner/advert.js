// No broadcast alias here: owner/broadcast.js owns that command.
import { mixedCard } from '../../lib/interactiveKit.js';
import { ALPHA_HEADER_JPEG } from '../../menu/alphaHeader.js';

// Edit text here
const TEXT = {
  description: "Send an announcement card (owner only). Usage: .advert <text>",
  usage: '📢 *Advert*\n\nUsage: {prefix}advert <text>\nExample: {prefix}advert Hello everyone, promo today!',
  footer: 'Λ NEXORA ALPHA',
  contactDeveloper: '👑 Contact Developer',
  newAdvert: '📢 New Advert',
};

export default {
  name: 'advert',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const text = args.join(' ').trim();
    if (!text) return m.reply(TEXT.usage.replaceAll('{prefix}', p));

    await mixedCard(sock, m.from, {
      title: 'NEXORA ALPHA',
      image: ALPHA_HEADER_JPEG,
      body: `📢 ${text}`,
      footer: TEXT.footer,
      buttons: [
        { kind: 'url', label: TEXT.contactDeveloper, url: 'https://wa.me/moonson3' },
        { kind: 'action', label: TEXT.newAdvert, id: `${p}advert` },
      ],
    }, { quoted: m });
  },
};
