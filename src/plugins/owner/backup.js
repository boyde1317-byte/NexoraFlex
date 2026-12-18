import { backupDir, listBackups, runBackup, restoreBackup } from '../../lib/backupService.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Database backup manager: .backup [now|list|restore <file>]",
  snapshotsKeptCountLast: `• *Snapshots kept:* {count}
• *Last backup:* {mtime} ({size} KB)
• *Retention:* 7 days, auto every 24h`,
  snapshotsKeptNoneYet: "• *Snapshots kept:* none yet\n• *Retention:* 7 days, auto every 24h\n\nRun `{prefix}backup now` for the first snapshot.",
  backups: "🗄️ BACKUPS",
  backupFailed: "Backup failed.",
  snapshotSavedNameSize: "Snapshot saved: `{name}` ({size} KB)",
  noSnapshotsYetUse: "No snapshots yet. Use `.backup now`.",
  backupsCount: "🗄️ BACKUPS ({count})",
  usagePrefixBackupRestore: "Usage: `{prefix}backup restore db-YYYYMMDD-HHmmss.json` — pick from `{prefix}backup list`.",
  restoredTargetSafetyCopy: "Restored `{target}`. A safety copy of the previous state was written to `db.json.pre-restore`.",
  unknownOptionSubUse: "Unknown option `{sub}`. Use `{prefix}backup`, `{prefix}backup now`, `{prefix}backup list` or `{prefix}backup restore <file>`.",
  backupsTitle: "BACKUPS",
  headerFile: "File",
  headerSize: "Size",
  headerAge: "Age",
  restoreFooter: "{prefix}backup restore <file> to roll back",
};

const ageText = (ms) => {
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
};

export default {
  name: 'backup',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ sock, m, args, prefix, db }) => {
    const p = prefix || '.';
    const sub = args[0]?.toLowerCase();

    if (!sub || sub === 'status') {
      const all = listBackups();
      const latest = all[0];
      const body = all.length
        ? fill(TEXT.snapshotsKeptCountLast, { count: all.length, mtime: ageText(latest.mtime), size: Math.round(latest.size / 1024) })
        : fill(TEXT.snapshotsKeptNoneYet, { prefix: p });
      return await m.reply.info(body, TEXT.backups);
    }

    if (sub === 'now') {
      await m.react('⏳');
      const res = runBackup(db);
      if (!res.ok) {
        await m.react('❌');
        return await m.reply.error(res.error || TEXT.backupFailed);
      }
      await m.react('✅');
      return await m.reply.success(fill(TEXT.snapshotSavedNameSize, { name: res.entry.name, size: Math.round(res.entry.size / 1024) }));
    }

    if (sub === 'list') {
      const all = listBackups();
      if (!all.length) return await m.reply.info(TEXT.noSnapshotsYetUse, TEXT.backupsTitle);
      return await richTableCard(sock, m.from, {
        title: fill(TEXT.backupsCount, { count: all.length }),
        headers: [TEXT.headerFile, TEXT.headerSize, TEXT.headerAge],
        rows: all.slice(0, 15).map(b => [
          b.name.replace(/^db-/, '').replace('.json', ''),
          `${Math.round(b.size / 1024)} KB`,
          ageText(b.mtime),
        ]),
        footer: fill(TEXT.restoreFooter, { prefix: p }),
      }, { quoted: m });
    }

    if (sub === 'restore') {
      const file = args[1];
      if (!file) return await m.reply.warn(fill(TEXT.usagePrefixBackupRestore, { prefix: p }));
      await m.react('⏳');
      const target = file.endsWith('.json') ? file : `${file}.json`;
      const res = restoreBackup(target, db);
      if (!res.ok) {
        await m.react('❌');
        return await m.reply.error(res.error);
      }
      await m.react('✅');
      return await m.reply.success(fill(TEXT.restoredTargetSafetyCopy, { target: target }));
    }

    return await m.reply.warn(fill(TEXT.unknownOptionSubUse, { sub: sub, prefix: p }));
  },
};
