import capabilities from '../../core/capabilities.js';
import { baileysBridge } from '../../core/baileysBridge.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Formats and validates JSON string.',
  usage: 'Usage: `{prefix}json <json string>` or reply to a message.',
  message: 'JSON FORMATTER',
  caption: '✅ Valid JSON',
  footer: '{botName} • Rich Code V2',
  text: '✅ *VALID JSON*\n\n```json\n{formatted}\n```',
  footer2: '{botName} • JSON',
  label: '📋 Copy Formatted JSON',
  invalid: 'Invalid JSON: {error}',
};

export default {
  name: 'jsonformat',
  aliases: ['json', 'prettyjson'],
  category: 'developer',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args, prefix }) => {
    let text = args.join(' ').trim();
    if (m.quoted && !text) {
      text = m.quoted.text;
    }

    if (!text) {
      return await m.reply.info(fill(TEXT.usage, { prefix }), TEXT.message);
    }

    try {
      const parsed = JSON.parse(text);
      const formatted = JSON.stringify(parsed, null, 2);

      if (capabilities.richResponse) {
        try {
          await baileysBridge.sendRichCode(sock, m.from, {
            code: formatted,
            language: 'json',
            caption: TEXT.caption,
            footer: fill(TEXT.footer, { botName: brand.name }),
          }, { quoted: m });
          return;
        } catch (err) {
          console.warn('[jsonformat] rich code card failed, button fallback:', err.message);
        }
      }

      await copyResultCard(sock, m.from, {
        text: fill(TEXT.text, { formatted }),
        footer: fill(TEXT.footer2, { botName: brand.name }),
        copyLabel: TEXT.label,
        copyValue: formatted
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(TEXT.invalid, { error: err.message }));
    }
  }
};
