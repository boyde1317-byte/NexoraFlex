import { resolveDisplayIdentity, resolveManyIdentities, mentionChip } from '../../lib/identity.js';
import { buildEnrichedContextInfo} from '../../lib/enrichContext.js';
import { withReactionStatus} from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Mentions all participants in the group with an optional message.',
  failed: 'Could not retrieve group participant list.',
  message: 'Attention everyone!',
  message2: '\n\n_Tagged: {length} member{value}_',
};


export default {
  name: 'tagall',
  aliases: ['everyone', 'all', 'announce'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    await withReactionStatus(m, async () => {
      const metadata = await m.getGroupMetadata();
      if (!metadata) {
        return await m.reply.error(TEXT.failed);
      }

      const participants    = metadata.participants;
      const mentions        = participants.map(p => p.id);
      const customMessage   = args.join(' ') || TEXT.message;

      let tagText = `📢 *${customMessage}*\n\n`;
        const tagIds = await resolveManyIdentities(sock, participants.map(p => p.id), m.from);
        for (const p of participants) {
          const id = tagIds.get(p.id);
          tagText += (id?.number ? `@${id.number}` : (id?.pushName ? `@${id.pushName}` : '@member')) + ' ';
        }
      tagText += fill(TEXT.message2, { length: participants.length, value: participants.length !== 1 ? 's' : '' });

      // ── Single message: @-mention announcement + branded thumbnail +
            await sock.sendMessage(m.from, { text: tagText, mentions, contextInfo: buildEnrichedContextInfo() }, {});
    });
  },
};
