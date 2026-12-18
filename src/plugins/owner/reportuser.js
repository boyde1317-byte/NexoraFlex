import { sendSocketResult } from '../../lib/socketCards.js';
import { resolveTargetJid, parseReportReason, hasSocketMethod } from '../../lib/socketTargets.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Report a user. Usage: .reportuser @user [spam|harassment|impersonation|scam|other]",
  socketDoesNotExpose: "This socket does not expose reportUser — the bot needs baileys 0.3.18-r22 or newer.",
  usageReportuserUserReason: "Usage: `.reportuser @user [reason]` — or reply to their message with `.reportuser [reason]`",
  userReport: "🚨 USER REPORT",
  sentConfirmed: "✅ Sent & confirmed",
  sentNoConfirmationLikely: "⚠️ Sent, no confirmation (likely went through)",
  userReportFailedErr: "User report failed: {err}",
};

export default {
  name: 'reportuser',
  aliases: ['userreport'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 10000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, jid }) => {
    if (!hasSocketMethod(sock, 'reportUser')) {
      return await m.reply.error(TEXT.socketDoesNotExpose);
    }
    const target = resolveTargetJid(m, args);
    if (!target) {
      return await m.reply.error(TEXT.usageReportuserUserReason);
    }
    const reason = parseReportReason(args);
    try {
      const acked = await sock.reportUser(target, reason);
      return await sendSocketResult(sock, jid, m, {
        title: TEXT.userReport,
        rows: [
          ['Target', target],
          ['Reason', reason],
          ['Status', acked ? TEXT.sentConfirmed : TEXT.sentNoConfirmationLikely],
        ],
      });
    } catch (err) {
      console.error('[reportuser]', err?.message || err);
      return await m.reply.error(fill(TEXT.userReportFailedErr, { err: err?.message || err }));
    }
  },
};
