import { withReactionStatus } from '../../lib/cosmetics.js';
import { peekPairRequest, removePairRequest, getPairRequests } from '../../core/sessionManager.js';
import { client } from '../../core/client.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "SUPER OWNER — deny a pending .pair request. Usage: .pairdeny <number>",
  superOwnerOnlySuper: "*Super owner only.* Only the super owner can deny pairing requests.",
  noPendingRequestNumber: "*No pending request for that number.* See `{prefix}pairrequests`.",
  noPendingPairingRequests: "*No pending pairing requests.*",
  pairDeny: "PAIR DENY",
  severalRequestsPendingPick: `*Several requests pending — pick one:*

{list}`,
  pairingRequestPhoneWas: "❌ Your pairing request for +{phone} was *denied* by the owner.",
  deniedRequestPhoneWas: "✅ *Denied.* The request for +{phone} was removed and the requester notified.",
};

export default {
  name: 'pairdeny',
  aliases: ['pdeny', 'denypair'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    if (!(await m.isSuperOwner)) {
      console.warn('[CMD-DENY] pairdeny: sender is not in SUPER_OWNER_NUMBERS');
      return await m.reply.error(TEXT.superOwnerOnlySuper);
    }

    let req = null;
    if (args[0]) {
      req = peekPairRequest(args[0]);
      if (!req) {
        return await m.reply.error(fill(TEXT.noPendingRequestNumber, { prefix: p }));
      }
    } else {
      const all = getPairRequests();
      if (all.length === 1) {
        req = all[0];
      } else if (all.length === 0) {
        return await m.reply.info(TEXT.noPendingPairingRequests, TEXT.pairDeny);
      } else {
        return await m.reply.info(
          fill(TEXT.severalRequestsPendingPick, { list: all.map(r => `\`${p}pairdeny ${r.phone}\` ← +${r.phone} (${r.name || 'unknown'})`).join('\n') }),
          TEXT.pairDeny
        );
      }
    }

    return await withReactionStatus(m, async () => {
      removePairRequest(req.phone);
      try {
        if (client.socket?.user) {
          await client.socket.sendMessage(req.dmJid, {
            text: fill(TEXT.pairingRequestPhoneWas, { phone: req.phone }),
          });
        }
      } catch (_) {}
      return await m.reply.success(fill(TEXT.deniedRequestPhoneWas, { phone: req.phone }));
    });
  },
};
