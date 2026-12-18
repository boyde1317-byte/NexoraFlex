
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Changes the group subject/name.',
  usage: 'Usage: `{prefix}setname <new name>`',
  message: '✏️ GROUP NAME',
  message2: '✏️ Group name changed to: *{name}*. Fresh identity. ✦',
  failed: 'Failed to update name: {error}',
};
export default {
  name: 'setname',
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true, botAdmin: true },
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const name = args.join(' ');
    if (!name) {
      return await m.reply.info(fill(TEXT.usage, { prefix: p }), TEXT.message);
    }
    
    try {
      await sock.groupUpdateSubject(m.from, name);
      await m.reply.success(fill(TEXT.message2, { name }));
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
