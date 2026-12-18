import { withReactionStatus } from '../../lib/cosmetics.js';
import { pairSession, peekPairRequest, removePairRequest, getPairRequests } from '../../core/sessionManager.js';
import { client } from '../../core/client.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "SUPER OWNER — approve a pending .pair request. Usage: .pairapprove <number>",
  superOwnerOnly: "*Super owner only.* Only the super owner can approve pairing requests.",
  noPendingRequestNumber: "*No pending request for that number.* See `{prefix}pairrequests` for the queue.",
  noPendingPairingRequests: "*No pending pairing requests.*",
  pairApprove: "PAIR APPROVE",
  severalRequestsPendingPick: `*Several requests pending — pick one:*

{list}`,
  pairingRequestPhoneWas: `✅ *Your pairing request for +{phone} was APPROVED!*

The pairing code arrives next — enter it on that phone: WhatsApp → Settings → Linked Devices → Link a Device → *Link with phone number instead*. It is valid for a couple of minutes.`,
  approvedPairingChannelOpen: `✅ *Approved — pairing channel open for +{phone}.*

The code is being delivered to {name}'s DM. I'll confirm once the number links.`,
  pairingFailedAfterApproval: "*Pairing failed after approval:* {err}\n\nThe request was kept — try again with `{prefix}pairapprove {phone}` or deny it with `{prefix}pairdeny {phone}`.",
};

export default {
  name: 'pairapprove',
  aliases: ['papprove', 'approvepair'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    if (!(await m.isSuperOwner)) {
      console.warn('[CMD-DENY] pairapprove: sender is not in SUPER_OWNER_NUMBERS');
      return await m.reply.error(
        TEXT.superOwnerOnly
      );
    }

    // Resolve the target request: by number, or the sole pending one.
    let req = null;
    if (args[0]) {
      req = peekPairRequest(args[0]);
      if (!req) {
        return await m.reply.error(
          fill(TEXT.noPendingRequestNumber, { prefix: p })
        );
      }
    } else {
      const all = getPairRequests();
      if (all.length === 1) {
        req = all[0];
      } else if (all.length === 0) {
        return await m.reply.info(TEXT.noPendingPairingRequests, TEXT.pairApprove);
      } else {
        return await m.reply.info(
          fill(TEXT.severalRequestsPendingPick, { list: all.map(r => `\`${p}pairapprove ${r.phone}\` ← +${r.phone} (${r.name || 'unknown'})`).join('\n') }),
          TEXT.pairApprove
        );
      }
    }

    return await withReactionStatus(m, async () => {
      try {
        // The pairing code goes to the requester's DM (stored at request time).
        await pairSession(req.phone, { notifyJid: req.dmJid });
        removePairRequest(req.phone);
        console.log(`[SESSION] +${req.phone} request approved by super owner — pairing code sent to ${req.dmJid}`);

        // Tell the requester the good news (code follows separately).
        try {
          if (client.socket?.user) {
            await client.socket.sendMessage(req.dmJid, {
              text: fill(TEXT.pairingRequestPhoneWas, { phone: req.phone }),
            });
          }
        } catch (_) {}

        return await m.reply.success(
          fill(TEXT.approvedPairingChannelOpen, { phone: req.phone, name: req.name || 'the requester' })
        );
      } catch (err) {
        return await m.reply.error(
          fill(TEXT.pairingFailedAfterApproval, { err: err.message || err, prefix: p, phone: req.phone })
        );
      }
    });
  },
};
