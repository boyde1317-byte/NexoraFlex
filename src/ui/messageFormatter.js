import { profileTemplate } from './templates/profile.js';
import { systemTemplate } from './templates/system.js';
import { getRandomResponse } from '../nexora-messages.js';
import { toSmallcaps } from '../lib/smallcaps.js';
import { toFancy } from '../lib/fancyFonts.js';

// Bold-sans the first sentence. Markup-safe for env-var names, unlike
// native _italic_ whose delimiters collide with their underscores.
function boldLead(text) {
  const m = text.match(/^(.+?[.!?])(\s+|$)([\s\S]*)$/);
  if (!m) return toFancy('sans', text);
  const [, head, sep, rest] = m;
  return `${toFancy('sans', head)}${sep}${rest}`;
}

// Severity wrappers. The exact sentinel words below ('Done.', 'Error.',
// 'Processing...' ...) delegate to the common strings — plugins sending
// those words rely on it, so keep the list in sync with callers.
export const messageFormatter = {
  success(message) {
    if (!message) return getRandomResponse('success');
    const trimmed = message.trim();
    if (trimmed === 'Done.' || trimmed === 'Success.' || trimmed === 'Command executed.') {
      return getRandomResponse('success');
    }
    return `🪺 ${message}`;
  },

  error(message) {
    if (!message) return getRandomResponse('error');
    const trimmed = message.trim();
    if (trimmed === 'Error.' || trimmed === 'Failed.') {
      return getRandomResponse('error');
    }
    const clean = message.replace(/^(❌ Error: |❌ |Error: )/i, '');
    return `⨯ ${boldLead(clean)}`;
  },

  warn(message) {
    if (!message) return getRandomResponse('warning');
    return `❌️ ${boldLead(message)}`;
  },

  info(message, title = '') {
    if (!message) return '';
    const formattedTitle = title && title !== 'INFO' && title !== 'PROCESSING'
      ? `*${toSmallcaps(title)}*\n`
      : '';
    return `☕ ${formattedTitle}${message}`;
  },

  loading(message = 'Processing...') {
    if (message === 'Downloading media...' || message === 'Processing...') {
      return getRandomResponse('loading');
    }
    return `∘ ${message}`;
  },

  profile(profileData) {
    return profileTemplate(profileData);
  },

  system(systemData) {
    return systemTemplate(systemData);
  },
};

export default messageFormatter;
