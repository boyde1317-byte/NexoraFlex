import { richTableCard } from '../../lib/interactiveKit.js';
import { actionCard } from '../../lib/interactiveKit.js';
import { getPairRequests } from '../../core/sessionManager.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "SUPER OWNER — list pending pairing requests. Usage: .pairrequests",
  superOwnerOnly: "*Super owner only.*",
  noPendingPairingRequests: "*No pending pairing requests.*\n\nAnyone can file one with `{prefix}pair <number>`.",
  pairRequests: "PAIR REQUESTS",
  pendingPairingRequestNumber: `📶 *1 PENDING PAIRING REQUEST*

Number: +{phone}
Requested by: {name}

Approving opens the pairing channel — the code goes to the requester's DM.`,
  requestsExpireAfterMinutes: "Requests expire after ~15 minutes",
  approve: "✅ Approve",
  deny: "❌ Deny",
  pendingPairingRequestsCount2: "📶 PENDING PAIRING REQUESTS ({count})",
  pairapproveNumberPairdenyNumber: ".pairapprove <number> / .pairdeny <number> • expire after ~15m",
  pendingPairingRequestsCount: "*PENDING PAIRING REQUESTS ({count})*\n\n{list}\n\n`{prefix}pairapprove <number>` or `{prefix}pairdeny <number>` to act.",
  headerNumber: "Number",
  headerRequestedBy: "Requested by",
  headerAge: "Age",
};

export default {
  name: 'pairrequests',
  aliases: ['pairlist', 'pairqueue'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { owner: true },
  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';
    if (!(await m.isSuperOwner)) {
      console.warn('[CMD-DENY] pairrequests: sender is not in SUPER_OWNER_NUMBERS');
      return await m.reply.error(TEXT.superOwnerOnly);
    }

    const all = getPairRequests();
    if (!all.length) {
      return await m.reply.info(fill(TEXT.noPendingPairingRequests, { prefix: p }), TEXT.pairRequests);
    }

    // Single request → straight to the interactive card.
    if (all.length === 1) {
      const r = all[0];
      try {
        return await actionCard(sock, m.from, {
          text: fill(TEXT.pendingPairingRequestNumber, { phone: r.phone, name: r.name || 'unknown' }),
          footer: TEXT.requestsExpireAfterMinutes,
        }, [
          { label: TEXT.approve, cmd: `.pairapprove ${r.phone}` },
          { label: TEXT.deny,    cmd: `.pairdeny ${r.phone}` },
        ], { quoted: m });
      } catch (err) {
        // fall through to the table below
      }
    }

    try {
      return await richTableCard(sock, m.from, {
        title: fill(TEXT.pendingPairingRequestsCount2, { count: all.length }),
        headers: [TEXT.headerNumber, TEXT.headerRequestedBy, TEXT.headerAge],
        rows: all.map(r => [
          `+${r.phone}`,
          r.name || 'unknown',
          `${Math.max(1, Math.round((Date.now() - r.ts) / 60000))}m ago`,
        ]),
        footer: TEXT.pairapproveNumberPairdenyNumber,
      }, { quoted: m });
    } catch (err) {
      return await m.reply(
        fill(TEXT.pendingPairingRequestsCount, { count: all.length, list: all.map(r => `+${r.phone} — ${r.name || 'unknown'} (filed ${Math.max(1, Math.round((Date.now() - r.ts) / 60000))}m ago)`).join('\n'), prefix: p })
      );
    }
  },
};
