import { greetingBuilder } from '../greetingBuilder.js';
import { greetingConfig } from '../greetingConfig.js';
import { imageManager } from '../../images/imageManager.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  thisGroup: 'this group',
  goodbyeFrom: 'Goodbye from {group}',
  memberFooter: 'Member #{memberCount} • {botName}',
  thanksFooter: '{thanks} • {botName}',
};

// Style 5 (product card): greeting copy as the product description.
// The @mention travels in `mentions` — product cards have no inline
// mention markup. Product id/price/currency fields stay verbatim.

const PRODUCT_CURRENCY = (process.env.GREETING_CARD_CURRENCY || 'USD').toUpperCase();

const ownJid = (sock) => {
  const id = sock?.user?.id || '';
  return `${id.split(':')[0].replace(/@s\.whatsapp\.net$/, '')}@s.whatsapp.net`;
};

export async function resolveMenuBanner() {
  try {
    const img = await imageManager.getMenuImage(5);
    if (img?.buffer) return img.buffer;
    if (img?.source?.startsWith?.('http')) {
      const res = await fetch(img.source);
      if (res.ok) return Buffer.from(await res.arrayBuffer());
    }
  } catch { /* fall through to the static asset */ }

  try {
    const url = ASSET_URLS.menuBanner || ASSET_URLS.thumbnail;
    if (url) {
      const res = await fetch(url);
      if (res.ok) return Buffer.from(await res.arrayBuffer());
    }
  } catch { /* no banner — card without image */ }

  return null;
}

export function buildGreetingProductCard({ text, variables = {}, isWelcome = true, banner = null, sock = null } = {}) {
  const groupName = variables.groupName || TEXT.thisGroup;
  const title = fill(isWelcome ? strings.greetings.welcomeTitle : TEXT.goodbyeFrom, { group: groupName });
  const displayName = brand.display?.name || brand.name;
  const footer = isWelcome
    ? fill(TEXT.memberFooter, { memberCount: variables.memberCount ?? '—', botName: displayName })
    : fill(TEXT.thanksFooter, { thanks: strings.greetings.thanksForBeingHere, botName: displayName });

  return {
    product: {
      productId: `NX-${isWelcome ? 'WELCOME' : 'GOODBYE'}-${Date.now().toString(36).toUpperCase()}`,
      title: title.slice(0, 120),
      description: String(text || title).slice(0, 400),
      priceAmount1000: 999000,
      currencyCode: PRODUCT_CURRENCY,
      productImageCount: 1,
      firstImageId: 'IMG-MENU-BANNER',
    },
    businessOwnerJid: ownJid(sock),
    body: title.slice(0, 120),
    footer,
    ...(banner ? { image: banner } : {}),
    ...(variables.mentionJid ? { mentions: [variables.mentionJid] } : {}),
  };
}

export const welcome5 = {
  id: 5,
  name: 'Product Card',

  async render({ sock, variables, isWelcome }) {
    const template = isWelcome
      ? greetingConfig.getWelcomeText()
      : greetingConfig.getGoodbyeText();
    const text = greetingBuilder.buildText(template, variables);

    let banner = null;
    if (variables.profilePicUrl) {
      try {
        const res = await fetch(variables.profilePicUrl);
        if (res.ok) {
          const raw = Buffer.from(await res.arrayBuffer());
          try {
            const { default: sharp } = await import('sharp');
            banner = await sharp(raw).resize(640, 640, { fit: 'cover' }).jpeg({ quality: 85 }).toBuffer();
          } catch { banner = raw; }
        }
      } catch { /* fall through to menu banner */ }
    }
    if (!banner) banner = await resolveMenuBanner();

    return buildGreetingProductCard({ text, variables, isWelcome, banner, sock });
  },
};

export default welcome5;
