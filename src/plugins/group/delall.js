import { getOutgoingKeys, dropOutgoing } from '../../lib/outgoingCache.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Delete every message the bot recently sent in this chat',
  error: 'Nothing to sweep — I have no recent sent messages cached for this chat.',
  message: '🧹 Sweeping my last *{length}* message{value}…',
  already: '🧹 Swept *{deleted}* of *{length}* — {missed} were too old or already gone.',
  message2: '🧹 Swept all *{deleted}* messages. Spotless. ✦',
};

const MAX_SWEEP = 200;
const PACE_MS   = 180;

export default {
  name: 'delall',
  aliases: ['clearall', 'sweep', 'clearchat'],
  category: 'group',
  description: TEXT.description,
  cooldown: 10000,
  permissions: { admin: true, owner: true },
  execute: async ({ sock, m }) => {
    // Snapshot BEFORE the heads-up reply — otherwise the heads-up sweeps itself
    const keys = getOutgoingKeys(m.from);
    if (!keys.length) {
      return await m.reply.error(
        TEXT.error
      );
    }

    const batch = keys.slice(-MAX_SWEEP);
    await m.reply(fill(TEXT.message, { length: batch.length, value: batch.length !== 1 ? 's' : '' }));

    let deleted = 0;
    const gone = [];
    for (const key of batch) {
      try {
        await sock.sendMessage(m.from, { delete: key });
        deleted++;
        gone.push(key.id);
      } catch (_) { /* too old / already gone — skip */ }
      await new Promise(r => setTimeout(r, PACE_MS));
    }
    dropOutgoing(m.from, gone);

    const missed = batch.length - deleted;
    const summary = missed > 0
      ? fill(TEXT.already, { deleted, length: batch.length, missed })
      : fill(TEXT.message2, { deleted });
    await m.reply(summary);
  },
};
