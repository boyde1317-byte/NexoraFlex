
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Changes the group description.',
  usage: 'Usage: `{prefix}setdesc <new description>`',
  message: '📝 GROUP DESCRIPTION',
  message2: '📝 Group description updated. Looking sharp. ✦',
  failed: 'Failed to update description: {error}',
};
export default {
  name: 'setdesc',
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true, botAdmin: true },
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const desc = args.join(' ');
    if (!desc) {
      return await m.reply.info(fill(TEXT.usage, { prefix: p }), TEXT.message);
    }
    
    try {
      await sock.groupUpdateDescription(m.from, desc);
      await m.reply.success(TEXT.message2);
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
