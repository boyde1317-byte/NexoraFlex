import os from 'os';
import { client } from '../../core/client.js';
import { db } from '../../database/db.js';
import { formatUptime } from '../../lib/utils.js';
import { galaxyBarCard } from '../../lib/interactiveKit.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Shows host and bot system diagnostics in a native Galaxy flows card.',
  unknown: 'Unknown',
  report: '◈ *{botName} System Diagnostics*\n\n*» HOST*\nPlatform : {platform} {arch} (v{release})\nHostname : {hostname}\nUptime   : {hostUptime}\n\n*» CPU*\nModel    : {cpuModel}\nCores    : {cores}\nLoad     : {cpuLoad}\n\n*» MEMORY*\nRAM      : {ramBar} {ramPct}% ({ramUsed} / {ramTotal})\nHeap     : {heapBar} {heapPct}% ({rssMb} MB RSS)\nNode     : {node}\n\n*» BOT*\nPlugins  : {plugins} commands, {aliases} aliases\nUptime   : {botUptime}\nUsers    : {users} • Groups: {groups}',
  footer: '© {botName} • System Diagnostics',
  barText: '⚡ System Flows',
  statsButton: '📊 Bot Stats',
  latencyButton: '⚡ Latency',
  menuButton: '☰ Main Menu',
};

const _bar = (p, size = 10) =>
  '█'.repeat(Math.round((p / 100) * size)) + '░'.repeat(size - Math.round((p / 100) * size));

const _fmtRam = (b) => {
  const mb = b / 1024 / 1024;
  return mb >= 1024 ? (mb / 1024).toFixed(2) + ' GB' : mb.toFixed(0) + ' MB';
};

export default {
  name: 'system',
  aliases: ['sysinfo', 'sysdiag'],
  category: 'general',
  description: TEXT.description,
  cooldown: 5000,

  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';

    const totalRam = os.totalmem();
    const usedRam = totalRam - os.freemem();
    const ramPct = (usedRam / totalRam) * 100;
    const cpuLoad = os.loadavg()[0].toFixed(2);
    const cores = os.cpus().length;
    const cpuModel = (os.cpus()[0]?.model || TEXT.unknown).trim();
    const mem = process.memoryUsage();
    const rssMb = Math.round(mem.rss / 1024 / 1024);
    const heapPct = Math.round((mem.heapUsed / mem.heapTotal) * 100);
    const pluginsLoaded = client.commands.size;
    const aliasesCount = client.aliases.size;
    const users = Object.keys(db.data?.users || {}).length;
    const groups = Object.keys(db.data?.groups || {}).length;

    const body = fill(TEXT.report, {
      botName: brand.name,
      platform: os.platform(), arch: os.arch(), release: os.release(),
      hostname: os.hostname(), hostUptime: formatUptime(os.uptime()),
      cpuModel, cores, cpuLoad,
      ramBar: _bar(ramPct), ramPct: ramPct.toFixed(0),
      ramUsed: _fmtRam(usedRam), ramTotal: _fmtRam(totalRam),
      heapBar: _bar(heapPct), heapPct, rssMb, node: process.version,
      plugins: pluginsLoaded, aliases: aliasesCount,
      botUptime: formatUptime(process.uptime()), users, groups,
    });


    try {
      await galaxyBarCard(sock, m.from, {
        text: body,
        footer: fill(TEXT.footer, { botName: brand.name }),
        barText: TEXT.barText,
        extraButtons: [
          { text: TEXT.statsButton, id: p + 'stats' },
          { text: TEXT.latencyButton, id: p + 'ping' },
          { text: TEXT.menuButton, id: p + 'menu' },
        ],
      }, { quoted: m });
    } catch (err) {
      console.warn('[system] galaxyBarCard failed, plain fallback:', err.message);
      await m.reply(body);
    }
  },
};
