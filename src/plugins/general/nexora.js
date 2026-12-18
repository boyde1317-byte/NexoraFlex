import brand from '../../../config/brand.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { AIRich } from '../../lib/NIXCODE.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Show the original native feature card.',
  title: '{botName} • Native Showcase',
  body: 'A clean, extensible WhatsApp framework built around reliable transport, focused modules, and polished chat experiences.',
  footer: '{signature} • {version}',
  portfolio: 'Portfolio',
  contact: 'Contact',
  fallback: '◈ {botName}\n{description}\n\n{tagline}\n\nPortfolio: {portfolioUrl}\nContact: {contactUrl}',
  labels: {
    core: 'CORE', engine: 'ENGINE', ui: 'UI', security: 'SECURITY', ai: 'AI',
    module: 'MODULE', role: 'ROLE',
  },
};

const FEATURES = [
  [TEXT.labels.core, brand.core],
  [TEXT.labels.engine, brand.engine],
  [TEXT.labels.ui, brand.ui],
  [TEXT.labels.security, brand.security],
  [TEXT.labels.ai, brand.ai],
];

export const NEXORA_CARD_CONTENT = Object.freeze({
  title: fill(TEXT.title, { botName: brand.name }),
  subtitle: brand.description,
  body: TEXT.body,
  footer: fill(TEXT.footer, { signature: brand.signature, version: brand.version }),
  features: FEATURES,
});

export function buildNexoraCard(sock) {
  return new AIRich(sock)
    .setTitle(NEXORA_CARD_CONTENT.title)
    .setSubtitle(NEXORA_CARD_CONTENT.subtitle)
    .addImage(ASSET_URLS.thumbnail)
    .addText(NEXORA_CARD_CONTENT.body, { citation: false })
    .addTable([
      [TEXT.labels.module, TEXT.labels.role],
      ...NEXORA_CARD_CONTENT.features,
    ])
    .addFooterLinks([
      { text: TEXT.portfolio, url: 'https://moonson-portfolio.fly.dev/' },
      { text: TEXT.contact, url: brand.contact.link },
    ])
    .setFooter(NEXORA_CARD_CONTENT.footer);
}

export default {
  name: 'nexora',
  aliases: ['ncard'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock }) => {
    try {
      await buildNexoraCard(sock).send(m.from, { quoted: m });
    } catch (error) {
      console.warn('[nexora] rich card failed:', error?.message || error);
      await m.reply(fill(TEXT.fallback, {
        botName: brand.name, description: brand.description, tagline: brand.tagline,
        portfolioUrl: 'https://moonson-portfolio.fly.dev/', contactUrl: brand.contact.link,
      }));
    }
  },
};
