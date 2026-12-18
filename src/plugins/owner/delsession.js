import { withReactionStatus } from '../../lib/cosmetics.js';
import { removeSession, normalizeSessionPhone } from '../../core/sessionManager.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Log out and remove an extra session. Usage: .delsession <number>",
  usagePrefixDelsessionNumber: "Usage: `{prefix}delsession <number with country code>` — removes that linked session and logs it out.",
  deleteSession: "DELETE SESSION",
  notAllowedCanOnly: "*Not allowed.* You can only remove your own session. Only the super owner can unpair other numbers.",
  resDisconnected: "*{res}*{disconnected}",
  couldNotRemoveSession: "*Could not remove session:* {err}",
  disconnectedNote: " The number was online and has been disconnected.",
};

export default {
  name: 'delsession',
  aliases: ['removesession', 'unpair'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    if (!args.length) {
      return await m.reply.info(
        fill(TEXT.usagePrefixDelsessionNumber, { prefix: p }),
        TEXT.deleteSession
      );
    }

    // SUPER OWNER: can unpair ANY session. A paired session's own owner can
    // unpair ONLY their own session — never other people's.
    const target   = normalizeSessionPhone(args[0]);
    const isSuper  = await m.isSuperOwner;
    if (sock._nexoraExtraSession && !isSuper && target !== sock._nexoraSessionPhone) {
      console.warn(`[CMD-DENY] delsession: paired-session owner tried to unpair +${target}`);
      return await m.reply.error(
        TEXT.notAllowedCanOnly
      );
    }

    return await withReactionStatus(m, async () => {
      try {
        const res = await removeSession(args[0]);
        return await m.reply.success(
          fill(TEXT.resDisconnected, { res: res.message, disconnected: res.wasOnline ? TEXT.disconnectedNote : '' })
        );
      } catch (err) {
        return await m.reply.error(fill(TEXT.couldNotRemoveSession, { err: err.message || err }));
      }
    });
  },
};
