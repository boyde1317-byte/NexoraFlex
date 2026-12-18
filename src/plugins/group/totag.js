
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Reply to a message with .totag to forward it while mentioning everyone.',
  replyHint: 'Reply to the message you want to tag everyone on.',
  failed: 'Could not read the participant list.',
  failed2: 'Forward failed: {error}',
};
/**
 * totag.js — forward a quoted message and mention every member on it.
 *
 * Ported from Rem Bot's group-totag.js. Their version forwarded m.quoted.fakeObj
 * with a mentions array; we rebuild the forward through Baileys' forward API so
 * the quoted payload survives the trip, and we cap the mention list so a 1000
 * member group cannot blow the node size limit.
 */
export default {
  name: 'totag',
  aliases: ['mentionall'],
  category: 'group',
  description: TEXT.description,
  cooldown: 3000,
  permissions: { groupOnly: true, admin: true },
  execute: async ({ sock, m }) => {
    if (!m.quoted) return await m.reply.error(TEXT.replyHint);
    const metadata = await m.getGroupMetadata().catch(() => null);
    if (!metadata) return await m.reply.error(TEXT.failed);

    const mentions = metadata.participants.map(p => p.id).filter(Boolean).slice(0, 500);
    const chat = m.chat || m.from;
    try {
      await sock.sendMessage(chat, {
        forward: {
          key: m.quoted.key,
          message: m.quoted.message ?? m.quoted.msg,
        },
        mentions,
      });
    } catch (err) {
      return await m.reply.error(fill(TEXT.failed2, { error: err.message }));
    }
    return true;
  },
};
