import { repostDeletedEntry } from '../../lib/antiGuard.js';
import { findRetrievableMessage } from '../../lib/retrieveStore.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Retrieve the latest deleted message in this chat.',
  empty: '❌ No message with ID {requestedId} was recorded in this chat.',
  empty2: '❌ No retrievable message has been recorded in this chat yet.',
  message: '🗑️ *Retrieved deleted message* — @{num}',
  text: '{header}.\n\nThe message was recorded as *{type}*, but its media is no longer available for download.',
};

export default {
  name: 'retrieve',
  aliases: ['getdeleted', 'recoverdeleted'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args }) => {
    const requestedId = args[0]?.trim();
    const entry = findRetrievableMessage(m.from, requestedId);
    if (!entry) {
      return m.reply(
        requestedId
          ? fill(TEXT.empty, { requestedId })
          : TEXT.empty2,
      );
    }

    const num = String(entry.sender || '').split('@')[0].split(':')[0];
    const mentions = entry.sender ? [entry.sender] : [];
    const header = fill(TEXT.message, { num });
    if (entry.body && (entry.type === 'conversation' || entry.type === 'extendedTextMessage')) {
      return sock.sendMessage(m.from, {
        text: `${header}:

${entry.body.slice(0, 3000)}`,
        mentions,
      });
    }

    try {
      if (await repostDeletedEntry(sock, m.from, entry)) return;
    } catch (err) {
      console.warn('[RETRIEVE] Media restore failed:', err.message || err);
    }

    return sock.sendMessage(m.from, {
      text: fill(TEXT.text, { header, type: entry.type }),
      mentions,
    });
  },
};
