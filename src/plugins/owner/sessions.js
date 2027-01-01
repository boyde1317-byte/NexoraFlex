import { richTableCard } from '../../lib/interactiveKit.js';
import { listSessions, MAX_EXTRA_SESSIONS } from '../../core/sessionManager.js';
import { getSessionSystemReport } from '../../core/sessionSystem.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  noExtraSessionsYet: "*No extra sessions yet.*\n\nLink one with `{prefix}pair <number with country code>`.",
  linkedSessions: "🔗 LINKED SESSIONS",
  nexoraCountMaxSessions: "NEXORA • {count}/{max} sessions",
  linkedSessionsCountMax: `*LINKED SESSIONS ({count}/{max})*

{list}`,
  description: "List extra linked bot sessions.",
  sessionsTitle: "SESSIONS",
  headerName: "Name",
  headerNumber: "Number",
  headerStatus: "Status",
  statusOnline: "🟢 Online",
  statusAwaitingCode: "🟡 Awaiting code",
  statusReconnecting: "🔁 Reconnecting",
  statusStarting: "⏳ Starting",
};

export async function listAndSend(sock, m, prefix) {
  let list = getSessionSystemReport();

  // Privacy: a paired session's owner only sees their own session — the
  // full roster (every paired number) is for main-socket owners and the
  // super owner.
  if (sock._nexoraExtraSession && !(await m.isSuperOwner)) {
    list = list.filter(s2 => s2.phone === sock._nexoraSessionPhone);
  }
  if (!list.length) {
    return await m.reply.info(
      fill(TEXT.noExtraSessionsYet, { prefix: prefix || '.' }),
      TEXT.sessionsTitle
    );
  }
  const rows = list.map((s, i) => [
    `${i + 1}. ${s.name || '—'}`,
    `+${s.phone}`,
    s.status === 'online' ? TEXT.statusOnline
      : s.status === 'awaiting_code' ? TEXT.statusAwaitingCode
      : s.status === 'reconnecting' ? TEXT.statusReconnecting
      : s.status === 'starting' ? TEXT.statusStarting
      : `⚪ ${s.status}${s.lastError ? ` (${s.lastError})` : ''}`,
    s.health != null ? `${s.health}%` : '—',
  ]);
  try {
    return await richTableCard(sock, m.from, {
      title: TEXT.linkedSessions,
      headers: [TEXT.headerName, TEXT.headerNumber, TEXT.headerStatus, 'Health'],
      rows,
      footer: fill(TEXT.nexoraCountMaxSessions, { count: list.length, max: MAX_EXTRA_SESSIONS }),
    }, { quoted: m });
  } catch (err) {
    console.warn('[sessions] table card failed:', err.message);
    return await m.reply(
      fill(TEXT.linkedSessionsCountMax, { count: list.length, max: MAX_EXTRA_SESSIONS, list: list.map((s) => `+${s.phone} — ${s.name || '—'} — ${s.status}`).join('\n') })
    );
  }
}

export default {
  name: 'sessions',
  aliases: ['listsessions'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { owner: true },
  execute: async ({ sock, m, prefix }) => listAndSend(sock, m, prefix || '.'),
};
