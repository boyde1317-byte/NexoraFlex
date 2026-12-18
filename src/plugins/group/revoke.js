
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Revokes the current group invite link and generates a new one.',
  message: '🔗 Group invite link has been revoked and reset.',
  failed: 'Failed to revoke invite link: {error}',
};
export default {
  name: 'revoke',
  aliases: ['resetlink'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true, botAdmin: true },
  cooldown: 5000,
  execute: async ({ m, sock }) => {
    try {
      await sock.groupRevokeInvite(m.from);
      await m.reply.success(TEXT.message);
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
