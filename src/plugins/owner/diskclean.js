import fs from 'node:fs';
import Database from 'better-sqlite3';
import { pruneCrmStore } from '../../lib/crmStore.js';

// Edit text here
const TEXT = {
  description: 'Prune CRM messages older than N days (default 14) and vacuum dbs (owner only).',
  done: '🧹 *Disk clean done*\nCRM: {delMsgs} messages + {delNodes} nodes pruned ({remaining} kept)\nVacuumed: {vacuumed}\nRun .diskusage to see the new total.',
  failed: '⨯ Disk clean failed: {error}',
};

export default {
  name: 'diskclean',
  aliases: ['cleandisk'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 30000,
  execute: async ({ m, args }) => {
    const days = Math.max(1, parseInt(args[0], 10) || 14);
    try {
      await m.react('🧹');
      const r = pruneCrmStore(days);
      const vacuumed = [];
      for (const name of ['retrieve.db', 'richsniff.db', 'scp.sqlite']) {
        const path = `/app/data/${name}`;
        if (!fs.existsSync(path)) continue;
        try {
          const db = new Database(path);
          db.exec('VACUUM');
          db.pragma('wal_checkpoint(TRUNCATE)');
          db.close();
          vacuumed.push(name);
        } catch {}
      }
      await m.reply(TEXT.done
        .replace('{delMsgs}', r.delMsgs)
        .replace('{delNodes}', r.delNodes)
        .replace('{remaining}', r.remaining)
        .replace('{vacuumed}', vacuumed.join(', ') || 'none'));
    } catch (e) {
      await m.reply(TEXT.failed.replace('{error}', e.message));
    }
  },
};
