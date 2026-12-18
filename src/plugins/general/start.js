import { sendStartCard, sendStartContact } from '../../lib/startCard.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Start chatting card (card / quick / legacy / contact variants).',
  body: '» *Hey there* 👋\n  › Nice to meet you, I\'m {botName}.\n\n_Tap below to continue in a private chat._',
  footer: '© {botName}',
  button: '💬 Start chatting',
  sendAction: 'Sending the start card',
};

export default {
  name: 'start',
  aliases: ['hi', 'hello'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,

  execute: async ({ sock, m, args, prefix = '.' }) => {
    const variant = (args?.[0] || '').toLowerCase();
    const name = brand.display?.name || brand.name;

    const body = fill(TEXT.body, { botName: brand.name });

    try {
      if (variant === 'contact') {
        await sendStartContact(sock, m.from, { quoted: m });
        return;
      }

      const kind = variant === 'quick' ? 'quick_reply' : variant === 'legacy' ? 'legacy' : 'cta_url';
      await sendStartCard(sock, m.from, {
        body,
        footer: fill(TEXT.footer, { botName: name }),
        label: TEXT.button,
        kind,
        // Tapping the quick reply posts its id; route it to the contact card so
        // one more tap opens the DM (a quick reply cannot open a link itself).
        replyId: `${prefix}start contact`,
        quoted: m,
      });
    } catch (err) {
      console.error('[start] Error:', err);
      await m.reply.error(fill(strings.common.failedAction, { action: TEXT.sendAction, error: err.message }));
    }
  },
};
