import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Creates a custom interactive poll in the chat.',
  usage: 'Invalid format. Usage: `{prefix}poll Question | Option1 | Option2 | ...`',
  tooFew: 'You must provide at least {min} voting options.',
  tooMany: 'Maximum {max} voting options allowed.',
  sendAction: 'Sending the poll',
};

export default {
  name: 'poll',
  aliases: ['vote', 'survey'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const text = args.join(' ');
    if (!text || !text.includes('|')) {
      return await m.reply.error(fill(TEXT.usage, { prefix: p }));
    }

    const parts = text.split('|').map(s => s.trim());
    const question = parts[0];
    const options = parts.slice(1);

    if (options.length < 2) {
      return await m.reply.error(fill(TEXT.tooFew, { min: 2 }));
    }

    if (options.length > 12) {
      return await m.reply.error(fill(TEXT.tooMany, { max: 12 }));
    }

    try {
      await sock.sendMessage(m.from, {
        poll: {
          name: question,
          values: options,
          selectableCount: 1,
        }
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(strings.common.failedAction, { action: TEXT.sendAction, error: err.message }));
    }
  }
};
