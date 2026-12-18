import { sendSocketResult } from '../../lib/socketCards.js';
import { resolveTargetJid, hasSocketMethod } from '../../lib/socketTargets.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Report a chat for spam. Usage: .reportspam [@user|number] [count 1-5]",
  socketDoesNotExpose: "This socket does not expose reportSpam — the bot needs baileys 0.3.18-r22 or newer.",
  reportId: "Report ID",
  messagesIncluded: "Messages included",
  spamReport: "🚨 SPAM REPORT",
  spamReportWasNot: "Spam report was not accepted{value}",
  noReportingDataCaptured: "No reporting data captured for this chat yet. The bot must receive a message from them after boot before a tag-based spam report can be sent. Try `.reportuser` instead — it needs no captured messages.",
  spamReportFailedErr: "Spam report failed: {err}",
  rowStatus: "Status",
  reportAccepted: "✅ Report accepted",
};

export default {
  name: 'reportspam',
  aliases: ['spamreport'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 10000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, jid }) => {
    if (!hasSocketMethod(sock, 'reportSpam')) {
      return await m.reply.error(TEXT.socketDoesNotExpose);
    }
    const target = resolveTargetJid(m, args) || jid;
    const countArg = args.find(a => /^\d+$/.test(a) && Number(a) >= 1 && Number(a) <= 5);
    const maxMessages = countArg ? Number(countArg) : 5;
    try {
      const result = await sock.reportSpam(target, { maxMessages });
      if (result?.success) {
        const rows = [
          ['Target', target],
          [TEXT.rowStatus, TEXT.reportAccepted],
        ];
        if (result.reportId) rows.push([TEXT.reportId, result.reportId]);
        if (result.messageCount) rows.push([TEXT.messagesIncluded, String(result.messageCount)]);
        return await sendSocketResult(sock, jid, m, { title: TEXT.spamReport, rows });
      }
      return await m.reply.error(fill(TEXT.spamReportWasNot, { value: result?.error ? `: ${result.error}` : '.' }));
    } catch (err) {
      console.error('[reportspam]', err?.message || err);
      if (String(err?.message || '').includes('no reporting_tag')) {
        return await m.reply.error(TEXT.noReportingDataCaptured);
      }
      return await m.reply.error(fill(TEXT.spamReportFailedErr, { err: err?.message || err }));
    }
  },
};
