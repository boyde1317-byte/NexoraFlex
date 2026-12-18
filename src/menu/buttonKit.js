// Button builders shared by the menu styles and info cards.

import brand from '../../config/brand.js';
import { toSmallcaps } from '../lib/smallcaps.js';
import { strings } from '../../config/strings.js';

// Edit text here
const TEXT = {
  menu: 'Menu',
  allCommandsDesc: 'Browse every category',
  ai: 'AI',
  aiDesc: 'AI chat and generation',
  download: 'Download',
  downloadDesc: 'Media downloaders',
  utility: 'Utility',
  utilityDesc: 'Utility commands',
  games: 'Games',
  gamesDesc: 'Mini games',
  group: 'Group',
  groupDesc: 'Group management',
  media: 'Media',
  mediaDesc: 'Media and sticker tools',
  ownerDesc: 'Owner commands',
  about: 'About',
  aboutDesc: 'Bot info',
};

const displayName = brand.display?.name || brand.name;

export function buildNavigationButton(prefix) {
  const p = prefix || '.';
  // Rows route through `help <category>`, never `menu <category>`:
  // `menu` only accepts a menu style id/name, not a category.
  const categories = [
    { title: toSmallcaps(strings.menu.allCommands), description: TEXT.allCommandsDesc, id: `${p}help` },
    { title: toSmallcaps(TEXT.ai),       description: TEXT.aiDesc,       id: `${p}help ai` },
    { title: toSmallcaps(TEXT.download), description: TEXT.downloadDesc, id: `${p}help download` },
    { title: toSmallcaps(TEXT.utility),  description: TEXT.utilityDesc,  id: `${p}help utility` },
    { title: toSmallcaps(TEXT.games),    description: TEXT.gamesDesc,    id: `${p}help games` },
    { title: toSmallcaps(TEXT.group),    description: TEXT.groupDesc,    id: `${p}help group` },
    { title: toSmallcaps(TEXT.media),    description: TEXT.mediaDesc,    id: `${p}help media` },
    { title: toSmallcaps(strings.menu.owner), description: TEXT.ownerDesc, id: `${p}help owner` },
    { title: toSmallcaps(TEXT.about),    description: TEXT.aboutDesc,    id: `${p}about` },
  ];
  return {
    buttonText: { displayText: `☰ ${toSmallcaps(strings.menu.navigation)}` },
    buttonId: 'menu_nav',
    type: 1,
    nativeFlowInfo: {
      name: 'single_select',
      paramsJson: JSON.stringify({
        title: toSmallcaps(strings.menu.selectCategory),
        sections: [{
          title: `${displayName} ${toSmallcaps(TEXT.menu)}`,
          rows: categories,
        }],
      }),
    },
  };
}

export function buildPillButton(text, id) {
  return { displayText: text, id, type: 1 };
}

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

// CTA rows for interactiveMessage cards (full-width, not pill rows).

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
