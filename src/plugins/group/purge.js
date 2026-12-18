import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Delete multiple messages. Usage: .purge <count> | reply + .purge',
  usage: 'Usage: `{prefix}purge <count>` (deletes last N bot messages)\nOr reply to a message with `{prefix}purge`',
  error: 'Message store not available.',
  empty: 'No cached messages found to purge.',
  title: 'Purge Complete',
  title2: '🗑️ Deleted {deleted} message{value}',
  failed: 'Purge failed: {error}',
};

export default {
  name: 'purge',
  aliases: ['prune', 'delmsg'],
  category: 'group',
  description: TEXT.description,
  cooldown: 3000,
  permissions: { admin: true, owner: true },
  execute: async ({ sock, m, args , prefix }) => {
    const p = prefix || '.';
    const count = parseInt(args[0], 10) || 0;

    if (count === 0 && !m.quoted) {
      return await m.reply.error(
        fill(TEXT.usage, { prefix: p })
      );
    }

    try {
      let deleted = 0;

      if (count > 0) {
        // Delete the last N messages (the bot's own messages)
        // We can only delete messages we can access — use the store
        const store = sock.opts?.messageStore;
        if (!store) return await m.reply.error(TEXT.error);

        const chatMsgs = store.get(m.from);
        if (!chatMsgs || chatMsgs.size === 0) {
          return await m.reply.error(TEXT.empty);
        }

        const msgs = [...chatMsgs.values()].reverse().slice(0, count);
        for (const msg of msgs) {
          if (msg.key.fromMe || msg.key.id === m.key.id) {
            try {
              await sock.sendMessage(m.from, { delete: msg.key });
              deleted++;
              await new Promise(r => setTimeout(r, 200));
            } catch (_) {}
          }
        }
      } else if (m.quoted) {
        // Delete from the quoted message to the current message
        try {
          await sock.sendMessage(m.from, { delete: m.quoted.key });
          deleted++;
        } catch (_) {}
      }

      return await m.reply(asciiBuilder.box(TEXT.title, [
        fill(TEXT.title2, { deleted, value: deleted !== 1 ? 's' : '' }),
      ]), { contextInfo: buildEnrichedContextInfo() });
    } catch (err) {
      return await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  },
};
