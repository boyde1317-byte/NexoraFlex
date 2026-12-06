import brand from '../../../config/brand.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { AIRich } from '../../lib/NIXCODE.js';

const FEATURES = [
  ['CORE', 'Nexora Core v2'],
  ['ENGINE', 'Nexora Engine v2'],
  ['UI', 'Nexora Flow v2'],
  ['SECURITY', 'Nexora Guard v2'],
  ['AI', 'Nexora Intelligence v2'],
];

export const NEXORA_CARD_CONTENT = Object.freeze({
  title: `${brand.name} • Native Showcase`,
  subtitle: brand.description,
  body: 'A clean, extensible WhatsApp framework built around reliable transport, focused modules, and polished chat experiences.',
  footer: `${brand.signature} • ${brand.version}`,
  features: FEATURES,
});

/**
 * Build the compact native card used by `.nexora`.
 * The builder owns wire-format details; this command only supplies NEXORA content.
 */
export function buildNexoraCard(sock) {
  return new AIRich(sock)
    .setTitle(NEXORA_CARD_CONTENT.title)
    .setSubtitle(NEXORA_CARD_CONTENT.subtitle)
    .addImage(ASSET_URLS.thumbnail)
    .addText(NEXORA_CARD_CONTENT.body, { citation: false })
    .addTable([
      ['MODULE', 'ROLE'],
      ...NEXORA_CARD_CONTENT.features,
    ])
    .addFooterLinks([
      { text: 'Portfolio', url: 'https://moonson-portfolio.fly.dev/' },
      { text: 'Contact', url: brand.contact.link },
    ])
    .setFooter(NEXORA_CARD_CONTENT.footer);
}

export default {
  name: 'nexora',
  aliases: ['ncard'],
  category: 'general',
  description: 'Show the original NEXORA native feature card.',
  cooldown: 3000,
  execute: async ({ m, sock }) => {
    try {
      await buildNexoraCard(sock).send(m.from, { quoted: m });
    } catch (error) {
      console.warn('[nexora] rich card failed:', error?.message || error);
      await m.reply(
        `◈ ${brand.name}\n${brand.description}\n\n` +
        `${brand.tagline}\n\n` +
        `Portfolio: https://moonson-portfolio.fly.dev/\n` +
        `Contact: ${brand.contact.link}`,
      );
    }
  },
};
