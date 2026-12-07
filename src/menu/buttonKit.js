/**
 * buttonKit — the button builders that used to live in the buttonsCard menu.
 *
 * Style 4 (buttonsCard / single_select) is gone, but its helpers were doing
 * all the work on other surfaces: the category picker on the info cards, the
 * pill rows in location/order/newsletter/nativeFlow, and the CTA rows on the
 * interactive cards. They live here now, with no renderer attached.
 */

import brand from '../../config/brand.js';
import { toSmallcaps } from '../lib/smallcaps.js';

const displayName = brand.display?.name || brand.name;

export function buildNavigationButton(prefix) {
  const p = prefix || '.';
  // NOTE: these route through `.help <category>` (real command-category
  // browser), NOT `.menu <category>` — `.menu` only accepts a menu STYLE
  // name/id (aiDynamic, galaxyMenu, etc.), it has no concept of command
  // categories. Category names below match the real `category:` values
  // used across src/plugins/ (verified against the plugin source).
  const categories = [
    { title: toSmallcaps('All Commands'), description: 'Browse every category', id: `${p}help` },
    { title: toSmallcaps('AI'),           description: 'AI chat & generation',  id: `${p}help ai` },
    { title: toSmallcaps('Download'),     description: 'Media downloaders',     id: `${p}help download` },
    { title: toSmallcaps('Utility'),      description: 'Utility commands',      id: `${p}help utility` },
    { title: toSmallcaps('Games'),        description: 'Mini games',            id: `${p}help games` },
    { title: toSmallcaps('Group'),        description: 'Group management',      id: `${p}help group` },
    { title: toSmallcaps('Media'),        description: 'Media & sticker tools', id: `${p}help media` },
    { title: toSmallcaps('Owner'),        description: 'Owner commands',        id: `${p}help owner` },
    { title: toSmallcaps('About'),        description: 'Bot info',              id: `${p}about` },
  ];
  return {
    buttonText: { displayText: `☰ ${toSmallcaps('Navigation')}` },
    buttonId: 'menu_nav',
    type: 1,
    nativeFlowInfo: {
      name: 'single_select',
      paramsJson: JSON.stringify({
        title: toSmallcaps('Select Category'),
        sections: [{
          title: `${displayName} ${toSmallcaps('Menu')}`,
          rows: categories,
        }],
      }),
    },
  };
}

/**
 * Build a pill-style quick_reply button for buttonsMessage.
 */
export function buildPillButton(text, id) {
  return { displayText: text, id, type: 1 };
}

/**
 * Build a pill-style CTA URL button for buttonsMessage.
 * Renders as a pill but opens the URL when tapped.
 */
export function buildPillUrlButton(text, url) {
  return {
    displayText: text,
    id: 'cta_url_' + Math.random().toString(36).slice(2, 8),
    type: 1,
    nativeFlowInfo: {
      name: 'cta_url',
      paramsJson: JSON.stringify({ display_text: text, url }),
    },
  };
}

/**
 * Build a pill-style CTA Copy button for buttonsMessage.
 * Renders as a pill but copies text to clipboard when tapped.
 */
export function buildPillCopyButton(text, copyCode) {
  return {
    displayText: text,
    id: 'cta_copy_' + Math.random().toString(36).slice(2, 8),
    type: 1,
    nativeFlowInfo: {
      name: 'cta_copy',
      paramsJson: JSON.stringify({ display_text: text, copy_code: copyCode }),
    },
  };
}

/* ── CTA buttons for interactiveMessage ───────────────────────────────────
 * cards. These render as full-width CTA rows inside the card, not the pill
 * row that buttonsMessage/nativeFlow draws. sendCtaCard() accepts them
 * pre-built, or maps the older { text, url | copy | id } shape itself. */

export function buildCtaUrlButton(text, url) {
  return { name: 'cta_url', params: { display_text: text, url } };
}

export function buildCtaCopyButton(text, copyCode) {
  return { name: 'cta_copy', params: { display_text: text, copy_code: copyCode } };
}

export function buildCtaReplyButton(text, id) {
  return { name: 'quick_reply', params: { display_text: text, id } };
}

export function buildCtaCallButton(text, phone) {
  return { name: 'cta_call', params: { display_text: text, phone_number: `+${String(phone).replace(/[^0-9]/g, '')}` } };
}
