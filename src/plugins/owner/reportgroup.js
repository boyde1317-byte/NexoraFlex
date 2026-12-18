import { actionCard } from '../../lib/interactiveKit.js';
import { sendSocketResult } from '../../lib/socketCards.js';
import { normalizeJidInput, hasSocketMethod } from '../../lib/socketTargets.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Report a group (bot leaves it on success). Usage: .reportgroup [group JID] confirm",
  socketDoesNotExpose: "This socket does not expose reportGroup — the bot needs baileys 0.3.18-r22 or newer.",
  noGroupReportRun: "No group to report: run this inside a group, or pass a group JID. Usage: `.reportgroup <group JID> confirm`",
  reportingGroupMakesBot: "⚠️ Reporting this group makes the bot LEAVE it once WhatsApp accepts the report.\n\nGroup: {target}\n\nTap to confirm, or run `{confirmCmd}`",
  nexoraConfirmRequired: "NEXORA • Confirm required",
  yesReportLeave: "⚠️ Yes, report & leave",
  reportId: "Report ID",
  groupReport: "🚨 GROUP REPORT",
  groupReportWasNot: "Group report was not accepted{value} — the bot is still in the group.",
  groupReportFailedErr: "Group report failed: {err}",
  rowStatus: "Status",
  reportAcceptedLeft: "✅ Report accepted — bot left the group",
};

export default {
  name: 'reportgroup',
  aliases: ['groupreport'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 30000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, jid, isGroup, prefix }) => {
    if (!hasSocketMethod(sock, 'reportGroup')) {
      return await m.reply.error(TEXT.socketDoesNotExpose);
    }
    const p = prefix || '.';
    const explicit = args.map(normalizeJidInput).find(j => j?.endsWith('@g.us'));
    const target = explicit || (isGroup ? jid : null);
    if (!target) {
      return await m.reply.error(TEXT.noGroupReportRun);
    }
    if (!args.map(a => String(a).toLowerCase()).includes('confirm')) {
      const confirmCmd = explicit ? `${p}reportgroup ${target} confirm` : `${p}reportgroup confirm`;
      return await actionCard(sock, jid, {
        text: fill(TEXT.reportingGroupMakesBot, { target: target, confirmCmd: confirmCmd }),
        footer: TEXT.nexoraConfirmRequired,
      }, [
        { label: TEXT.yesReportLeave, cmd: confirmCmd },
      ], { quoted: m });
    }
    try {
      const result = await sock.reportGroup(target);
      if (result?.success) {
        const rows = [
          ['Group', target],
          [TEXT.rowStatus, TEXT.reportAcceptedLeft],
        ];
        if (result.reportId) rows.push([TEXT.reportId, result.reportId]);
        return await sendSocketResult(sock, jid, m, { title: TEXT.groupReport, rows });
      }
      return await m.reply.error(fill(TEXT.groupReportWasNot, { value: result?.error ? `: ${result.error}` : '' }));
    } catch (err) {
      console.error('[reportgroup]', err?.message || err);
      return await m.reply.error(fill(TEXT.groupReportFailedErr, { err: err?.message || err }));
    }
  },
};
