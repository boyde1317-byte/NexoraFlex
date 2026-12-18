import { db } from '../../database/db.js';
import { richTableCard } from '../../lib/interactiveKit.js';

function normalizeJid(target) {
  let jid = String(target || '').trim();
  if (!jid) return null;
  if (!jid.includes('@')) jid = jid.replace(/[^0-9]/g, '') + '@s.whatsapp.net';
  return jid.split(':')[0]; // strip linked-device suffix
}

import { resolveDisplayIdentity, resolveManyIdentities } from '../../lib/identity.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'View or forgive protection strikes: .warns [@user] • .warns reset @user',
  usage: 'Usage: `{prefix}warns reset @user` — or reply to their message.',
  message: '*{whoLabel}* carries no protection strikes.',
  message2: '🕊️ Forgiven — cleared *{whoLabel}*\'s protection strikes.',
  message3: '*{whoLabel}* carries no protection strikes. Sparkling record.',
  message4: '*{whoLabel}* is on strike *{count}/{maxWarns}*.\n\nAt {maxWarns} the anti-abuse suite removes them. Forgive with `{prefix}warns reset {whoLabel}`.',
  message5: '⚠️ PROTECTION STRIKES',
  message6: 'Nobody in this group carries protection strikes. ✦',
  title: '⚠️ PROTECTION STRIKES ({length})',
  message7: 'Member',
  message8: 'Strikes',
  footer: 'Forgive with {prefix}warns reset @user',
};

    // display label for a strike-carrier: phone when resolvable, else a safe name —
    // never the raw LID digits


export default {
  name: 'warns',
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true, owner: true },
  cooldown: 3000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const groupData = db.getGroup(m.from);
    const warns = { ...(groupData.warnings || {}) };
    const reset = args[0]?.toLowerCase() === 'reset';
    const target = m.mentioned?.[0] || m.quoted?.sender || (reset ? args[1] : args[0]);

    if (reset) {
      const jid = normalizeJid(target);
      if (!jid) return await m.reply.warn(fill(TEXT.usage, { prefix: p }));
      const who = await resolveDisplayIdentity(sock, jid, m.from);
      const whoLabel = who.number ? '+' + who.number : who.label;
      if (!warns[jid]) return await m.reply.info(fill(TEXT.message, { whoLabel }));
      delete warns[jid];
      db.setGroup(m.from, { warnings: warns });
      return await m.reply.success(fill(TEXT.message2, { whoLabel }));
    }

    if (target) {
      const jid = normalizeJid(target);
      const count = warns[jid] ?? 0;
      const who = await resolveDisplayIdentity(sock, jid, m.from);
      const whoLabel = who.number ? '+' + who.number : who.label;
      if (!count) return await m.reply.info(fill(TEXT.message3, { whoLabel }));
      return await m.reply.info(
        fill(TEXT.message4, { maxWarns: 3, whoLabel, count, prefix: p }),
        TEXT.message5,
      );
    }

    const entries = Object.entries(warns).filter(([, c]) => c > 0);
    if (!entries.length) return await m.reply.info(TEXT.message6, TEXT.message5);

    await m.react('⚠️');
    return await richTableCard(sock, m.from, {
      title: fill(TEXT.title, { length: entries.length }),
      headers: ['#', TEXT.message7, TEXT.message8],
      rows: await Promise.all(entries
        .sort((a, b) => b[1] - a[1])
        .map(async ([jid, c], i) => {
          const id = await resolveDisplayIdentity(sock, jid, m.from);
          return [String(i + 1), id.number ? '+' + id.number : id.label, `${c}/3`];
        })),
      footer: fill(TEXT.footer, { prefix: p }),
    }, { quoted: m });
  },
};
