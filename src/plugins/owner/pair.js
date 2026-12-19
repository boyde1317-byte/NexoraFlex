import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { actionCard, mixedCard } from '../../lib/interactiveKit.js';
import { pairPageUrl } from '../../lib/brand.js';
import { pairSession, addPairRequest, MAX_EXTRA_SESSIONS } from '../../core/sessionManager.js';
import { listAndSend } from './sessions.js';
import { config } from '../../../config/index.js';
import { client } from '../../core/client.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  requestsExpireAfterMinutes: "Requests expire after ~15 minutes.",
  pairingRequestNumberPhone: `📶 *PAIRING REQUEST*

Number: +{phone}
Requested by: {name}

Approving opens a pairing channel — the code goes to the requester's DM. {expires}`,
  botNamePairingApproval: "{botName} • Pairing approval",
  approve: "✅ Approve",
  deny: "❌ Deny",
  bodyApprovePairapprovePhone: `{body}

Approve: .pairapprove {phone}
Deny: .pairdeny {phone}`,
  description: "Link another number as a bot session. Super owner pairs directly; others file a request for approval. Usage: .pair <number>",
  linkAnotherWhatsappNumber: "*LINK ANOTHER WHATSAPP NUMBER*\n\n`{prefix}pair <number with country code>`\n\n• *Super owner:* pairs immediately — the code follows here (in groups it arrives in your DM instead, codes are never posted to a group).\n• *Anyone else:* files a request — the owner gets an Approve/Deny card, and the pairing code comes to your DM once approved.\n\nA linked number runs as its own NEXORA bot (max {max}). Requests expire after ~15 minutes.\n\n`{prefix}sessions` — list linked sessions\n`{prefix}pairrequests` — pending requests (super owner)",
  pairSession: "PAIR SESSION",
  nexoraPairing: "NEXORA Pairing",
  pairFromBrowser: "🌐 Pair from the browser",
  pairNumber: "Pair a number",
  linkedSessions: "📱 Linked sessions",
  openingPairingChannel: `🔌 *Opening a pairing channel for +{phone}…*

{note}It is valid for a couple of minutes — enter it on the other phone as soon as it appears.

I'll confirm once the number links.`,
  pairingFailedErr: "*Pairing failed:* {err}",
  pairingRequestRejectedErr: "*Pairing request rejected:* {err}",
  requestFiledButOwner: "*Request filed, but the owner could not be reached right now.* They will see it in `{prefix}pairrequests`.",
  pairingRequestSentPhone: `📨 *Pairing request sent for +{phone}.*

The owner was notified and will approve or deny it. Once approved, the pairing code arrives here in your DM — requests expire after ~15 minutes.`,
  pairingCodeDm: "The pairing code will arrive in your DM (codes never go to a group). ",
  pairingCodeHere: "The pairing code will arrive here in a few seconds. ",
};

/** Super owner DM target for approval cards. */
function superOwnerJid() {
  const num = config.superOwner?.[0];
  return num ? `${num}@s.whatsapp.net` : null;
}

/** Send the interactive Approve/Deny card to the super owner's DM via the
 *  MAIN socket (a request may arrive through a paired session's socket).
 *  Returns true when the card (or a plain fallback) got delivered. */
async function sendApprovalCard(req) {
  const target = superOwnerJid();
  if (!target) return false;
  const sock = client.socket;
  if (!sock?.user) return false;
  const expires = TEXT.requestsExpireAfterMinutes;
  const body =
    fill(TEXT.pairingRequestNumberPhone, { phone: req.phone, name: req.name || 'unknown', expires: expires });
  try {
    await actionCard(sock, target, {
      text: body,
      footer: fill(TEXT.botNamePairingApproval, { botName: config.botName }),
    }, [
      { label: TEXT.approve, cmd: `.pairapprove ${req.phone}` },
      { label: TEXT.deny,    cmd: `.pairdeny ${req.phone}` },
    ]);
    return true;
  } catch (err) {
    console.warn('[pair] approval card failed, plain fallback:', err.message || err);
    try {
      await sock.sendMessage(target, { text: fill(TEXT.bodyApprovePairapprovePhone, { body: body, phone: req.phone }) });
      return true;
    } catch (_) {
      return false;
    }
  }
}

export default {
  name: 'pair',
  aliases: ['addsession', 'linksession'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 10000,
  permissions: { owner: false },
  requestable: true, // passes the private-mode gate — approval still required
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const sub = (args[0] || '').toLowerCase();

    if (sub === 'list' || sub === 'sessions') {
      return await listAndSend(sock, m, p);
    }
    if (!args.length) {
      const usage =
        fill(TEXT.linkAnotherWhatsappNumber, { prefix: p, max: MAX_EXTRA_SESSIONS });
      // The self-service /pair page is the same session engine over the web,
      // so the usage card opens it in an in-app webview instead of making the
      // user copy a URL out of WhatsApp. Skipped when the deployment has no
      // known public base URL (see lib/brand.js).
      const webPair = pairPageUrl();
      if (!webPair) {
        return await m.reply.info(usage, TEXT.pairSession, { skipResponseMode: true });
      } // replyFn defaults to the rotating AI-persona quote (src/lib/ai.js)
      return await mixedCard(sock, m.from, { text: usage, footer: TEXT.nexoraPairing }, [
        { kind: 'webview', label: TEXT.pairFromBrowser, url: webPair, title: TEXT.pairNumber },
        { kind: 'action',  label: TEXT.linkedSessions,       cmd: `${p}sessions` },
      ], { quoted: m });
    }

    const raw = args[0];
    const isSuper = await m.isSuperOwner;

    if (isSuper) {
      // Codes go to a PRIVATE chat even when the command ran in a group.
      const codeJid = m.isGroup ? m.sender : m.from;
      const postingToDm = m.isGroup;
      return await withReactionStatus(m, async () => {
        try {
          await pairSession(raw, { notifyJid: codeJid });
          return await m.reply(
            fill(TEXT.openingPairingChannel, { phone: raw.replace(/[^0-9]/g, ''), note: (postingToDm
              ? TEXT.pairingCodeDm
              : TEXT.pairingCodeHere) }),
            { skipResponseMode: true }
          );
        } catch (err) {
          return await m.reply.error(fill(TEXT.pairingFailedErr, { err: err.message || err }), { skipResponseMode: true });
        }
      });
    }

    // Works from the main bot, a group, or even a paired session.
    const dmJid = m.isGroup ? m.sender : m.from;
    const pairId = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null);
    const name = m.pushName || (pairId.number ? '+' + pairId.number : pairId.label);
    let req;
    try {
      ({ req } = addPairRequest(raw, { dmJid, chatJid: m.from, name }));
    } catch (err) {
      return await m.reply.error(fill(TEXT.pairingRequestRejectedErr, { err: err.message || err }), { skipResponseMode: true });
    }
    const phone = (req && req.phone) || raw.replace(/[^0-9]/g, '');

    const delivered = await sendApprovalCard({ phone, dmJid, chatJid: m.from, name });
    if (!delivered) {
      return await m.reply.error(
        fill(TEXT.requestFiledButOwner, { prefix: p }),
        { skipResponseMode: true }
      );
    }
    return await m.reply.success(
      fill(TEXT.pairingRequestSentPhone, { phone: phone }),
      { skipResponseMode: true }
    );
  },
};
