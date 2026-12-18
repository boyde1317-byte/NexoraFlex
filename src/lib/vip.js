// vip.js — VIP unified-response kit (vipRichKit) + stats/about/credits surfaces (vipSurfaces).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { generateWAMessageFromContent } from 'baileys';
import { hoistAfterRelay, rehostRichCardMedia } from './richMediaHoist.js';
import { ASSET_URLS } from '../assets/assetUrls.js';
import brand from '../../config/brand.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.join(__dirname, '..', 'assets', 'htmlgames');

const VERIFICATION_SIGNATURE =
  'HAgEAkwAawAgV60r8LC1zhSDWyiFYBJWUVI4xgUu1c5EF3ibZoOXhByVMVFcM4AJlETvUyKTKIEJt9+q9TLa0BRuAJKEQdImFnIwZe0bfvAHWPCD+zTPDcsENCTIQ1Gf98f70kFTzECEAI7Z+F4IHhTfWj0DTvVXqEFx4lB21qgvGRIQCIH3wOh35UjNTCXeN0O6EBMSAKyGM0EBIFQZcPZ';

function loadCertificateChain() {
  try {
    const raw = fs.readFileSync(path.join(ASSETS_DIR, 'certificate.json'), 'utf-8');
    const chain = JSON.parse(raw);
    return Array.isArray(chain) ? chain : [];
  } catch {
    return [];
  }
}

export function productItemCard({ title, brand = 'N E X O R A', price, salePrice, productUrl, imageUrl, additionalImages = [], image = null }) {
  const candidateImage = image && typeof image === 'object'
    ? image
    : (typeof imageUrl === 'string' && /^https?:\/\//.test(imageUrl)
      ? { url: imageUrl, mime_type: 'image/jpeg' }
      : null);
  const validImage = candidateImage && typeof candidateImage.url === 'string'
    && /^https?:\/\//.test(candidateImage.url) ? candidateImage : null;
  return {
    title, brand,
    price: price || '✅ Success',
    ...(salePrice ? { sale_price: salePrice } : {}),
    product_url: productUrl || 'https://wa.me/moonson3',
    ...(validImage ? { image: validImage } : {}),
    additional_images: additionalImages,
    __typename: 'GenAIProductItemCardPrimitive',
  };
}

export function markdownText(text, citations = []) {
  return {
    text,
    inline_entities: citations.map((c, i) => ({
      key: `CI_${i}`,
      metadata: {
        reference_id: i + 1,
        reference_url: c.url,
        reference_title: c.title || c.url,
        reference_display_name: c.displayName || '🔗 Link',
        sources: [],
        __typename: 'GenAISearchCitationItem',
      },
    })),
    __typename: 'GenAIMarkdownTextUXPrimitive',
  };
}

export function followUpPills(textOrArray, type = 'SUGGESTED_PROMPT') {
  const pills = Array.isArray(textOrArray) ? textOrArray : [textOrArray];
  return pills.map((p) =>
    typeof p === 'object' ? { ...p, __typename: 'GenAIFollowUpSuggestionPillPrimitive' }
      : { prompt_text: p, prompt_type: type, __typename: 'GenAIFollowUpSuggestionPillPrimitive' });
}

export function extWidget({ title, subtitle, ctas = [] }) {
  return {
    __typename: 'GenAI3PExtWidgetPrimitive',
    header: {
      __typename: 'GenAI3PExtWidgetStandardHeader',
      title,
      ...(subtitle ? { subtitle } : {}),
    },
    body: {
      __typename: 'GenAI3PExtCalendarEventList',
      sections: [],
      ctas: ctas.map((c, i) => ({
        __typename: 'GenAI3PExtWidgetCTA',
        label: c.label || `Action ${i + 1}`,
        state: c.state || 'PENDING',
        kind: c.kind || 'OTHER',
        tool_call_id: c.toolCallId || String(i).padStart(2, '0'),
        toast: { __typename: 'GenAI3PExtWidgetToast', label: c.toast || c.label || 'OK' },
      })),
    },
  };
}

export function rawPrimitive(obj) {
  return obj;
}

export function singleSection(primitive) {
  return {
    view_model: { primitive, __typename: 'GenAISingleLayoutViewModel' },
    __typename: 'GenAIUnifiedResponseSection',
  };
}

export function hScrollSection(primitives) {
  return {
    view_model: { primitives, __typename: 'GenAIHScrollLayoutViewModel' },
    __typename: 'GenAIUnifiedResponseSection',
  };
}

export async function sendUnifiedRich(sock, jid, {
  sections, disclaimer = '', submessages = [], quoted = null,
  newsletter = null, mentionedJid = [], botJid = '867051314767696@bot',
  withProofs = true, additionalNodes,
} = {}) {
  if (!Array.isArray(sections) || sections.length === 0) {
    throw new Error('sendUnifiedRich: sections array required');
  }
  const responseId = crypto.randomUUID();
  const messageSecret = crypto.randomBytes(32); // required — Omegatech parity
  const stanzaId = crypto.randomBytes(16).toString('hex').toUpperCase();

  const unified = Buffer.from(JSON.stringify({
    response_id: responseId,
    sections,
  })).toString('base64');

  const certificateChain = withProofs ? loadCertificateChain() : [];

  const content = {
    messageContextInfo: {
      messageSecret,
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      botMetadata: {
        messageDisclaimerText: disclaimer,
        botResponseId: responseId,
        ...(certificateChain.length
          ? {
              verificationMetadata: {
                proofs: [
                  {
                    version: 1,
                    useCase: 1,
                    signature: VERIFICATION_SIGNATURE,
                    certificateChain,
                  },
                ],
              },
            }
          : {}),
      },
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          ...(submessages.length ? { submessages } : {}),
          unifiedResponse: { data: unified },
          contextInfo: {
            ...(quoted && typeof quoted === 'object'
              ? {
                  stanzaId: quoted.key?.id || stanzaId,
                  participant: quoted.key?.participant || quoted.participant,
                  quotedMessage: quoted.message ?? quoted,
                }
              : { stanzaId }),
            forwardingScore: 1,
            isForwarded: true,
            expiration: 7776000,
            forwardedAiBotMessageInfo: { botJid },
            forwardOrigin: 4,
            ...(mentionedJid.length ? { mentionedJid } : {}),
            ...(newsletter
              ? {
                  forwardedNewsletterMessageInfo: {
                    newsletterJid: newsletter.jid,
                    serverMessageId: newsletter.serverMessageId ?? 1,
                    newsletterName: newsletter.name || '',
                  },
                }
              : {}),
          },
        },
      },
    },
  };

  await rehostRichCardMedia(sock, content);
  const message = await generateWAMessageFromContent(jid, content, {
    userJid: sock.user?.id || '0@s.whatsapp.net',
  });
  await sock.relayMessage(jid, message.message, {
    messageId: message.key.id,
    ...(additionalNodes ? { additionalNodes } : {}),
  });
  try { hoistAfterRelay(sock, jid, content); } catch (_) { /* best effort */ }
  return { ok: true, key: message.key, responseId };
}

export const CHANNEL_URL = 'https://whatsapp.com/channel/0029Vb7eSHf42Dcmdd3XA326';
export const SUPPORT_URL = 'https://whatsapp.com/channel/0029Vb7eSHf42Dcmdd3XA326';
export const GITHUB_URL = 'https://github.com/boyde1317-byte/NexoraFlex';

const BOT = brand.name || 'NEXORA MD';

const chips = (items) => items.map((c) => ({
  url: c.url,
  title: c.title || c.displayName || c.url,
  displayName: c.displayName,
}));

const linkSection = () => singleSection(markdownText(
  `📢 *Channel:* ${CHANNEL_URL}`,
  chips([
    { url: CHANNEL_URL, displayName: '📢 Channel' },
  ])
));

const startShelf = (p) => hScrollSection([
  extWidget({
    title: '🍁Try next',
    ctas: [
      { label: 'Menu', toast: `Type ${p}menu`, toolCallId: '01' },
      { label: 'Stats', toast: `Type ${p}stats`, toolCallId: '02' },
      { label: 'Support', toast: 'Join the support group', toolCallId: '03' },
    ],
  }),
  ...followUpPills([`${p}menu`, `${p}stats`, `${p}ping`]),
]);

export async function sendStatsRich(sock, jid, { markdown, headline = '📊 Live', title = `${BOT} Statistics`, quoted = null } = {}) {
  return sendUnifiedRich(sock, jid, {
    disclaimer: 'Stats',
    submessages: [{ messageType: 2, messageText: `📊 ${title}` }],
    quoted,
    sections: [
      singleSection(productItemCard({
        title,
        brand: BOT,
        price: headline,
        productUrl: CHANNEL_URL,
        imageUrl: ASSET_URLS.menuBanner,
      })),
      singleSection(markdownText(markdown)),
      startShelf('.'),
      linkSection(),
    ],
  });
}

export async function sendAboutRich(sock, jid, { markdown, body, footer, status = '🟢 Online', quoted = null } = {}) {
  return sendUnifiedRich(sock, jid, {
    disclaimer: 'About',
    submessages: [{ messageType: 2, messageText: `ℹ️ ${body || BOT}` }],
    quoted,
    sections: [
      singleSection(productItemCard({
        title: body || BOT,
        brand: BOT,
        price: status,
        salePrice: footer ? String(footer).slice(0, 40) : undefined,
        productUrl: GITHUB_URL,
        imageUrl: ASSET_URLS.thumbnail,
      })),
      singleSection(markdownText(markdown)),
      startShelf('.'),
      linkSection(),
    ],
  });
}

export async function sendCreditsRich(sock, jid, { markdown, title = 'Credits', subtitle = 'The people behind the bot', quoted = null } = {}) {
  return sendUnifiedRich(sock, jid, {
    disclaimer: 'Credits',
    submessages: [{ messageType: 2, messageText: `💚 ${title}` }],
    quoted,
    sections: [
      singleSection(productItemCard({
        title,
        brand: BOT,
        price: `by ${(brand.creator || 'Moonson').split('/')[0].trim()}`,
        productUrl: GITHUB_URL,
        imageUrl: ASSET_URLS.thumbnail,
      })),
      singleSection(markdownText(markdown)),
      singleSection(markdownText(
        `⭐ *Source:* ${GITHUB_URL}`,
        chips([{ url: GITHUB_URL, displayName: '⭐ GitHub' }])
      )),
    ],
  });
}
