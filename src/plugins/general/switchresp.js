import { selectMenu } from '../../lib/interactiveKit.js';
import {
  DEFAULT_RESPONSE_MODE,
  RESPONSE_MODES,
  getResponseMode,
  normalizeResponseMode,
} from '../../lib/responseRenderer.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Choose how official bot replies are rendered.',
  done: '✅ Response renderer set to *{mode}*.',
  intro: '🎛️ *RESPONSE RENDERER*\n\nCurrent mode: *{mode}*\n\nChoose how {botName} should render official bot replies.',
  footer: 'This setting applies bot-wide and persists after restart.',
  button: 'Switch response style',
  sectionTitle: 'Response styles',
};

function modeStatus(mode) {
  return RESPONSE_MODES[mode]?.title || RESPONSE_MODES[DEFAULT_RESPONSE_MODE].title;
}

export default {
  name: 'switchresp',
  aliases: ['responsemode', 'respmode'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, sock, args, db, prefix }) => {
    const p = prefix || '.';
    const selected = args[0] ? normalizeResponseMode(args[0]) : null;
    const requested = args[0]?.toLowerCase();
    const valid = !requested || ['document', 'documentmessage', 'default', 'contact', 'quoted', 'quotedcards', 'cards', 'order', 'ordercard', 'order-card', 'catalog', 'catalogcard'].includes(requested);

    if (selected && valid) {
      db.setSessionSettings(sock, { responseMode: selected });
      return m.reply(fill(TEXT.done, { mode: modeStatus(selected) }));
    }

    const current = getResponseMode(db, sock);
    return selectMenu(sock, m.from, {
      text: fill(TEXT.intro, { mode: modeStatus(current), botName: brand.name }),
      footer: TEXT.footer,
    }, TEXT.button, [{
      title: TEXT.sectionTitle,
      rows: Object.values(RESPONSE_MODES).map((mode) => ({
        id: `${p}switchresp ${mode.key}`,
        title: mode.title,
        description: mode.description,
      })),
    }], [], { quoted: m });
  },
};
