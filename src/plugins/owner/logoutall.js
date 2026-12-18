import { withReactionStatus } from '../../lib/cosmetics.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { removeAllSessions } from '../../core/sessionManager.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "SUPER OWNER ONLY — log out and remove every paired session at once.",
  superOwnerOnlyCommand: "*Super owner only.* This command requires your number to be in SUPER_OWNER_NUMBERS (currently the main owner's number).",
  noPairedSessionsRemove: "*No paired sessions to remove.*",
  logoutAll: "LOGOUT ALL",
  allSessionsLoggedOut: "🚪 ALL SESSIONS LOGGED OUT",
  countRemovedCountFailed: "{count} removed • {count2} failed",
  allPairedSessionsRemoved: `*ALL PAIRED SESSIONS REMOVED ({count}/{count2})*

{n}`,
  headerNumber: "Number",
  headerResult: "Result",
  loggedOutRemoved: "✅ Logged out & removed",
  errorRow: "❌ {error}",
  loggedOutShort: "✅ logged out",
};

export default {
  name: 'logoutall',
  aliases: ['unpairall', 'killsessions', 'sessionpurge'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 30000,
  permissions: { owner: true },
  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';
    if (!(await m.isSuperOwner)) {
      console.warn(`[CMD-DENY] logoutall: sender is not in SUPER_OWNER_NUMBERS`);
      return await m.reply.error(
        TEXT.superOwnerOnlyCommand
      );
    }

    return await withReactionStatus(m, async () => {
      const results = await removeAllSessions();
      if (!results.length) {
        return await m.reply.info(TEXT.noPairedSessionsRemove, TEXT.logoutAll);
      }
      const ok    = results.filter(r => r.ok);
      const failed = results.filter(r => !r.ok);

      try {
        return await richTableCard(sock, m.from, {
          title: TEXT.allSessionsLoggedOut,
          headers: [TEXT.headerNumber, TEXT.headerResult],
          rows: results.map(r => [`+${r.phone}`, r.ok ? TEXT.loggedOutRemoved : fill(TEXT.errorRow, { error: r.error })]),
          footer: fill(TEXT.countRemovedCountFailed, { count: ok.length, count2: failed.length }),
        }, { quoted: m });
      } catch (err) {
        console.warn('[logoutall] table card failed:', err.message);
        return await m.reply(
          fill(TEXT.allPairedSessionsRemoved, { count: ok.length, count2: results.length, n: results.map(r => `+${r.phone} — ${r.ok ? TEXT.loggedOutShort : fill(TEXT.errorRow, { error: r.error })}`).join('\n') })
        );
      }
    });
  },
};
