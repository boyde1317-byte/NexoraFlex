import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Controls who can see your WhatsApp Status.",
  onlyBotOwnerCan: "Only the bot owner can change status privacy.",
  usagePrefixStatusprivacyAll: "Usage:\n• `{prefix}statusprivacy all` — Everyone\n• `{prefix}statusprivacy contacts` — Only contacts\n• `{prefix}statusprivacy contacts_blacklist` — All except blocked",
  statusPrivacySetInput: "✅ Status privacy set to: *{input}*",
  failedUpdateStatusPrivacy: "Failed to update status privacy: {error}",
};

export default {
  name: 'statusprivacy',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,

  execute: async ({ sock, m, args, prefix, isOwner }) => {
    const p = prefix || '.';

    if (!isOwner) {
      return await m.reply.error(TEXT.onlyBotOwnerCan);
    }

    const input = (args[0] || '').toLowerCase();
    const valid = ['all', 'contacts', 'contacts_blacklist'];

    if (!input || !valid.includes(input)) {
      return await m.reply.error(
        fill(TEXT.usagePrefixStatusprivacyAll, { prefix: p })
      );
    }

    await withReactionStatus(m, async () => {
      try {
        await sock.updateStatusPrivacy(input);
        await m.reply.success(fill(TEXT.statusPrivacySetInput, { input: input }));
      } catch (err) {
        await m.reply.error(fill(TEXT.failedUpdateStatusPrivacy, { error: err.message }));
      }
    });
  }
};
