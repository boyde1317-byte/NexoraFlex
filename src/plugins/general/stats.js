import { client} from '../../core/client.js';
import { db} from '../../database/db.js';
import { asciiBuilder} from '../../ui/asciiBuilder.js';
import { formatUptime} from '../../lib/utils.js';
import brand from '../../../config/brand.js';
import capabilities from '../../core/capabilities.js';
import { baileysBridge } from '../../core/baileysBridge.js';
import { sendStatsRich } from '../../lib/vipSurfaces.js';


import { buildEnrichedContextInfo} from '../../lib/enrichContext.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Shows comprehensive bot statistics — uptime, memory, commands, and health.',
  notAvailable: 'N/A',
  title: '{botName} Statistics',
  online: '✅ Online',
  offline: '❌ Offline',
  disconnected: '❌ Disconnected',
  onlinePlain: 'Online',
  disconnectedPlain: 'Disconnected',
  lineStatus: '▸ Status     : {status}',
  lineBotName: '▸ Bot Name   : {name}',
  lineBotNumber: '▸ Bot Number : {number}',
  lineUptime: '▸ Uptime     : {uptime}',
  lineRss: '▸ RSS Memory : {rss} MB',
  lineHeap: '▸ Heap Used  : {used} / {total} MB',
  lineExternal: '▸ External   : {external} MB',
  lineLoaded: '▸ Loaded     : {commands} commands, {aliases} aliases',
  lineExecutions: '▸ Executions : {count} total',
  lineErrors: '▸ Errors     : {count} total',
  topCommands: '  Top Commands:',
  topRow: '  {rank}. {name} — {uses} uses{errors}',
  errorsSuffix: ' ({count} errors)',
  lineUsers: '▸ Users      : {count}',
  lineGroups: '▸ Groups     : {count}',
  lineBanned: '▸ Banned     : {count}',
  linePremium: '▸ Premium    : {count}',
  lineFramework: '▸ Framework  : {botName} v{version}',
  lineCore: '▸ Core       : {core}',
  lineNode: '▸ Node.js    : {version}',
  linePlatform: '▸ Platform   : {platform} {arch}',
  topRowRich: '{rank}. *{name}* — {uses} uses{errors}',
  errSuffix: ' ({count} err)',
  topSection: '\n🏆 *Top commands*\n{top}\n',
  markdown: '🟢 *Status:* {status}\n🤖 *Bot:* {botName} ({botNumber})\n⏱️ *Uptime:* {uptime}\n\n🧠 *Heap:* {heapUsed} / {heapTotal} MB ({heapPct}%)\n📈 *RSS:* {rss} MB\n\n🧩 *Plugins:* {commands} commands, {aliases} aliases\n⚙️ *Executions:* {executions} · errors: {errors}\n{topSection}\n👥 *Users:* {users} · *Groups:* {groups}\n🚫 *Banned:* {banned} · 💎 *Premium:* {premium}\n\n📦 {brandName} v{version} · {platform} {arch}',
  botValue: '{name} ({number})',
  heapValue: '{used} / {total} MB ({pct}%)',
  rssValue: '{rss} MB',
  commandsValue: '{commands} commands, {aliases} aliases',
  topLabel: 'Top {rank}',
  topValue: '{name} — {uses} uses{errors}',
  coreValue: '{botName} v{version}',
  nodeValue: '{version} • {platform} {arch}',
  tableFooter: '{botName} • Rich Table V2',
  headings: {
    connection: 'Connection', performance: 'Performance', plugins: 'Plugins & Commands',
    database: 'Database', version: 'Version',
  },
  labels: {
    heap: 'Heap', status: 'Status', bot: 'Bot', uptime: 'Uptime', rss: 'RSS',
    commands: 'Commands', executions: 'Executions', errors: 'Errors', users: 'Users',
    groups: 'Groups', premium: 'Premium', banned: 'Banned', core: 'Core', node: 'Node',
    metric: 'Metric', value: 'Value',
  },
};

export default {
  name: 'stats',
  aliases: ['botstats', 'sysstats'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';
    const mem = process.memoryUsage();
    const uptime = formatUptime(process.uptime());
    const pluginsLoaded = client.commands.size;
    const aliasesCount = client.aliases.size;

    const pluginStats = client.getPluginStats ? client.getPluginStats() : {};
    const totalExecutions = Object.values(pluginStats).reduce((sum, s) => sum + (s.executions || 0), 0);
    const totalErrors = Object.values(pluginStats).reduce((sum, s) => sum + (s.errors || 0), 0);
    const topCommands = Object.entries(pluginStats)
      .sort((a, b) => (b[1].executions || 0) - (a[1].executions || 0))
      .slice(0, 5)
      .filter(([, s]) => s.executions > 0);

    const users = Object.keys(db.data?.users || {}).length;
    const groups = Object.keys(db.data?.groups || {}).length;
    const bannedUsers = Object.values(db.data?.users || {}).filter(u => u.banned).length;
    const premiumUsers = Object.values(db.data?.users || {}).filter(u => u.premium).length;

    const connected = client.socket?.user ? true : false;
    const botName = client.socket?.user?.name || brand.name;
    const botNumber = client.socket?.user?.id?.split(':')[0] || TEXT.notAvailable;

    const heapPct = Math.round((mem.heapUsed / mem.heapTotal) * 100);
    const rssMb = Math.round(mem.rss / 1024 / 1024);

    const L = TEXT.labels;
    const heapUsedMb = Math.round(mem.heapUsed / 1024 / 1024);
    const heapTotalMb = Math.round(mem.heapTotal / 1024 / 1024);
    const sections = [
      {
        heading: TEXT.headings.connection,
        lines: [
          fill(TEXT.lineStatus, { status: connected ? TEXT.online : TEXT.disconnected }),
          fill(TEXT.lineBotName, { name: botName }),
          fill(TEXT.lineBotNumber, { number: botNumber }),
          fill(TEXT.lineUptime, { uptime }),
        ],
      },
      {
        heading: TEXT.headings.performance,
        lines: [
          asciiBuilder.progressBar(heapPct, 20, L.heap),
          fill(TEXT.lineRss, { rss: rssMb }),
          fill(TEXT.lineHeap, { used: heapUsedMb, total: heapTotalMb }),
          fill(TEXT.lineExternal, { external: Math.round(mem.external / 1024 / 1024) }),
        ],
      },
      {
        heading: TEXT.headings.plugins,
        lines: [
          fill(TEXT.lineLoaded, { commands: pluginsLoaded, aliases: aliasesCount }),
          fill(TEXT.lineExecutions, { count: totalExecutions.toLocaleString() }),
          fill(TEXT.lineErrors, { count: totalErrors }),
          ...(topCommands.length > 0 ? ['', TEXT.topCommands] : []),
          ...topCommands.map(([name, s], i) =>
            fill(TEXT.topRow, { rank: i + 1, name, uses: s.executions, errors: s.errors > 0 ? fill(TEXT.errorsSuffix, { count: s.errors }) : '' })
          ),
        ],
      },
      {
        heading: TEXT.headings.database,
        lines: [
          fill(TEXT.lineUsers, { count: users.toLocaleString() }),
          fill(TEXT.lineGroups, { count: groups.toLocaleString() }),
          fill(TEXT.lineBanned, { count: bannedUsers }),
          fill(TEXT.linePremium, { count: premiumUsers }),
        ],
      },
      {
        heading: TEXT.headings.version,
        lines: [
          fill(TEXT.lineFramework, { botName: brand.name, version: brand.version }),
          fill(TEXT.lineCore, { core: brand.core }),
          fill(TEXT.lineNode, { version: process.version }),
          fill(TEXT.linePlatform, { platform: process.platform, arch: process.arch }),
        ],
      },
    ];

    if (capabilities.richResponse) {
      try {
        const top = topCommands
          .map(([name, s2], i) => fill(TEXT.topRowRich, { rank: i + 1, name, uses: s2.executions, errors: s2.errors > 0 ? fill(TEXT.errSuffix, { count: s2.errors }) : '' }))
          .join('\n');
        const markdown = fill(TEXT.markdown, {
          status: connected ? TEXT.onlinePlain : TEXT.disconnectedPlain,
          botName, botNumber, uptime, heapUsed: heapUsedMb, heapTotal: heapTotalMb, heapPct,
          rss: rssMb, commands: pluginsLoaded, aliases: aliasesCount,
          executions: totalExecutions.toLocaleString(), errors: totalErrors.toLocaleString(),
          topSection: top ? fill(TEXT.topSection, { top }) : '',
          users: users.toLocaleString(), groups: groups.toLocaleString(),
          banned: bannedUsers, premium: premiumUsers,
          brandName: brand.name, version: brand.version, platform: process.platform, arch: process.arch,
        });

        await sendStatsRich(sock, m.from, {
          markdown,
          headline: connected ? TEXT.online : TEXT.offline,
          title: fill(TEXT.title, { botName: brand.name }),
          quoted: m,
        });
        return;
      } catch (err) {
        console.warn('[stats] VIP card failed, trying the table:', err.message);
      }
    }

    if (capabilities.richResponse) {
      try {
        const richRows = [
          [L.status, connected ? TEXT.online : TEXT.disconnected],
          [L.bot, fill(TEXT.botValue, { name: botName, number: botNumber })],
          [L.uptime, uptime],
          [L.heap, fill(TEXT.heapValue, { used: heapUsedMb, total: heapTotalMb, pct: heapPct })],
          [L.rss, fill(TEXT.rssValue, { rss: rssMb })],
          [L.commands, fill(TEXT.commandsValue, { commands: pluginsLoaded, aliases: aliasesCount })],
          [L.executions, totalExecutions.toLocaleString()],
          [L.errors, totalErrors.toLocaleString()],
          ...topCommands.map(([name, s], i) =>
            [fill(TEXT.topLabel, { rank: i + 1 }), fill(TEXT.topValue, { name, uses: s.executions, errors: s.errors > 0 ? fill(TEXT.errSuffix, { count: s.errors }) : '' })]),
          [L.users, users.toLocaleString()],
          [L.groups, groups.toLocaleString()],
          [L.premium, String(premiumUsers)],
          [L.banned, String(bannedUsers)],
          [L.core, fill(TEXT.coreValue, { botName: brand.name, version: brand.version })],
          [L.node, fill(TEXT.nodeValue, { version: process.version, platform: process.platform, arch: process.arch })],
        ];
        return await baileysBridge.sendRichTable(sock, m.from, {
          title: fill(TEXT.title, { botName: brand.name }),
          headers: [L.metric, L.value],
          rows: richRows,
          footer: fill(TEXT.tableFooter, { botName: brand.name }),
        }, { quoted: m });
      } catch (err) {
        console.warn('[stats] rich table failed, ASCII fallback:', err.message);
      }
    }

    const text = asciiBuilder.sections(fill(TEXT.title, { botName: brand.name }), sections);

    await m.reply(text, { contextInfo: buildEnrichedContextInfo() });
  },
};
