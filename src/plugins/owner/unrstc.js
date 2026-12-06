import { removeReactions } from './stickerReact.js';

export default {
  name: 'unrstc',
  aliases: ['unreactsticker', 'unstickerreact'],
  category: 'owner',
  description: 'Remove this bot\'s recorded sticker reactions from a replied-to message.',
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
