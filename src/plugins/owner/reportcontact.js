import { sendSocketResult } from '../../lib/socketCards.js';
import { resolveTargetJid, hasSocketMethod } from '../../lib/socketTargets.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Report a contact. Usage: .reportcontact @user | .reportcontact <number>",
  socketDoesNotExpose: "This socket does not expose reportContact — the bot needs baileys 0.3.18-r22 or newer.",
  usageReportcontactUserReply: "Usage: `.reportcontact @user` — or reply to their message with `.reportcontact`, or pass a number.",
  reportId: "Report ID",
  contactReport: "🚨 CONTACT REPORT",
  contactReportWasNot: "Contact report was not accepted{value}",
  contactReportFailedErr: "Contact report failed: {err}",
  rowStatus: "Status",
  reportAccepted: "✅ Report accepted",
};

export default {
  name: 'reportcontact',
  aliases: ['contactreport'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 10000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, jid }) => {
    if (!hasSocketMethod(sock, 'reportContact')) {
      return await m.reply.error(TEXT.socketDoesNotExpose);
    }
    const target = resolveTargetJid(m, args);
    if (!target) {
      return await m.reply.error(TEXT.usageReportcontactUserReply);
    }
    try {
      const result = await sock.reportContact(target);
      if (result?.success) {
        const rows = [
          ['Target', target],
          [TEXT.rowStatus, TEXT.reportAccepted],
        ];
        if (result.reportId) rows.push([TEXT.reportId, result.reportId]);
        return await sendSocketResult(sock, jid, m, { title: TEXT.contactReport, rows });
      }
      return await m.reply.error(fill(TEXT.contactReportWasNot, { value: result?.error ? `: ${result.error}` : '.' }));
    } catch (err) {
      console.error('[reportcontact]', err?.message || err);
      return await m.reply.error(fill(TEXT.contactReportFailedErr, { err: err?.message || err }));
    }
  },
};
