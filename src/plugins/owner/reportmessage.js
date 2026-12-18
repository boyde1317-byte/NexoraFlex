import { sendSocketResult } from '../../lib/socketCards.js';
import { parseReportReason, hasSocketMethod } from '../../lib/socketTargets.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Report the message you reply to. Usage: reply with .reportmessage [spam|harassment|impersonation|scam|other]",
  socketDoesNotExpose: "This socket does not expose reportMessage — the bot needs baileys 0.3.18-r22 or newer.",
  replyMessageWantReport: "Reply to the message you want to report, then run `.reportmessage [reason]`",
  messageReport: "🚨 MESSAGE REPORT",
  messageId: "Message ID",
  sentConfirmed: "✅ Sent & confirmed",
  sentNoConfirmationLikely: "⚠️ Sent, no confirmation (likely went through)",
  messageReportFailedErr: "Message report failed: {err}",
};

export default {
  name: 'reportmessage',
  aliases: ['reportmsg', 'msgreport'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 10000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, jid }) => {
    if (!hasSocketMethod(sock, 'reportMessage')) {
      return await m.reply.error(TEXT.socketDoesNotExpose);
    }
    const messageId = m?.quoted?.key?.id;
    if (!messageId) {
      return await m.reply.error(TEXT.replyMessageWantReport);
    }
    const reason = parseReportReason(args);
    const participant = m.quoted.key.participant || m.quoted.sender || undefined;
    try {
      const acked = await sock.reportMessage(jid, messageId, reason, participant);
      return await sendSocketResult(sock, jid, m, {
        title: TEXT.messageReport,
        rows: [
          [TEXT.messageId, messageId],
          ['Reason', reason],
          ['Status', acked ? TEXT.sentConfirmed : TEXT.sentNoConfirmationLikely],
        ],
      });
    } catch (err) {
      console.error('[reportmessage]', err?.message || err);
      return await m.reply.error(fill(TEXT.messageReportFailedErr, { err: err?.message || err }));
    }
  },
};
