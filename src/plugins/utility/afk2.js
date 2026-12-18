import { getDisplayName } from '../../lib/displayName.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Mark yourself AFK with an optional reason. Usage: .afk2 [reason]',
  message: '{name} is now AFK{reason}',
};

export default {
  name: 'afk2',
  aliases: [],
  category: 'utility',
  description: TEXT.description,
  cooldown: 2000,
  execute: async ({ m, sock, args, db }) => {
    const reason = args.join(' ').trim();
    db.setUser(m.sender, {
      afk: { active: true, since: Date.now(), reason: reason || 'AFK' },
    });
    const name = await getDisplayName(sock, m.sender);
    await m.reply(fill(TEXT.message, { name, reason: reason ? ': ' + reason : '' }));
  },
};
