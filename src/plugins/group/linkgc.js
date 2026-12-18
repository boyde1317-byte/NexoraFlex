
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Show the current group invite link.',
  failed: 'Failed to get the group link: {error}',
};
/**
 * linkgc.js — .linkgc — show the current group invite link.
 *
 * Ported from luna-md/plugins/group-link-revoke.js, linkgc branch ONLY.
 * The revoke branch stays with NexoraFlex's own group/revoke.js
 * (.revoke / .resetlink), so it is not duplicated here.
 */

export default {
  name: 'linkgc',
  aliases: [],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true, botAdmin: true },
  cooldown: 5000,
  execute: async ({ m, sock }) => {
    try {
      const code = await sock.groupInviteCode(m.from);
      await m.reply(`https://chat.whatsapp.com/${code}`);
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  },
};
