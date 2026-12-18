import { removeReactions } from './stickerReact.js';

// Edit text here
const TEXT = {
  description: "Remove this bot's recorded sticker reactions from a replied-to message.",
};

export default {
  name: 'unrstc',
  aliases: ['unreactsticker', 'unstickerreact'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  execute: async ({ sock, m }) => {
    try {
      return await removeReactions(sock, m);
    } catch (error) {
      console.error('[UNRSTC] command failed:', error);
      return m.reply.error(error.message || 'Sticker reaction removal failed.');
    }
  },
};
