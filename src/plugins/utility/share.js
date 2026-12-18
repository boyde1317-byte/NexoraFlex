import { mixedCard } from '../../lib/interactiveKit.js';
import capabilities from '../../core/capabilities.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Make any text tappable-copyable: .share <text>',
  message: 'Send me the text to share and I\'ll return it as a copy-card:\n\n`{prefix}share 0x71C7656EC7ab88b098defB751B5405B23f4b9A02`\n`{prefix}share WiFi: nexora5g / pass: hunter2`',
  message2: '📤 SHARE',
  message3: '📤 *SHARE*\n\n{text}\n\n_Tap copy and it\'s on your clipboard — no re-typing, no typos._',
  footer: '{botName} Share',
  label: '📋 Copy',
};

export default {
  name: 'share',
  category: 'utility',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const text = args.join(' ').trim();
    if (!text) {
      return await m.reply.info(
        fill(TEXT.message, { prefix: p }),
        TEXT.message2,
      );
    }

    const body =
      fill(TEXT.message3, { text });

    try {
      return await mixedCard(sock, m.from, { text: body, footer: fill(TEXT.footer, { botName: brand.name }) }, [
        { kind: 'copy', label: TEXT.label, value: text },
      ], { quoted: m });
    } catch (err) {
      if (!capabilities.richResponse) throw err; // plain fallback below only for rich failures
      console.warn('[share] rich card failed, plain fallback:', err.message);
      return await m.reply(body);
    }
  },
};
