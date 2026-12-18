import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { AIRich } from '../../lib/NIXCODE.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Shows the short server and bot status report.',
  unknown: 'Unknown',
  title: '{botName} • SERVER STATUS',
  intro: '## Server status\n\n**Online** — response measured locally at **{speed} ms**.',
  tip: '© {botName} • Live host diagnostics',
  footer: 'Server status • English diagnostics',
  labels: {
    metric: 'Metric', value: 'Value', response: 'Response', botUptime: 'Bot uptime',
    serverUptime: 'Server uptime', platform: 'Platform', kernel: 'Kernel', cpu: 'CPU',
    load: 'Load', botMemory: 'Bot memory', serverRam: 'Server RAM', node: 'Node.js',
  },
};

function clock(ms) {
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor(ms / 60000) % 60;
  const seconds = Math.floor(ms / 1000) % 60;
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':');
}

export default {
  name: 'server',
  aliases: ['m', 'stat', 'infobot', 'serverstatus'],
  category: 'general',
  description: TEXT.description,
  cooldown: 2500,
  execute: async ({ sock, m }) => {
    const started = performance.now();
    await new Promise((resolve) => setTimeout(resolve, 10));
    const speed = (performance.now() - started).toFixed(2);
    const totalMem = os.totalmem();
    const usedMem = totalMem - os.freemem();
    const processMem = process.memoryUsage();
    const cpu = os.cpus()[0]?.model?.trim() || TEXT.unknown;
    const load = os.loadavg().map((value) => value.toFixed(2)).join(' / ');
    const L = TEXT.labels;
    const rows = [
      [L.response, `${speed} ms`],
      [L.botUptime, clock(process.uptime() * 1000)],
      [L.serverUptime, clock(os.uptime() * 1000)],
      [L.platform, `${os.platform()} ${os.arch()}`],
      [L.kernel, `${os.release()}`],
      [L.cpu, cpu.slice(0, 70)],
      [L.load, load],
      [L.botMemory, `${Math.round(processMem.rss / 1024 / 1024)} MB RSS • ${Math.round(processMem.heapUsed / 1024 / 1024)} MB heap`],
      [L.serverRam, `${(usedMem / 1024 / 1024 / 1024).toFixed(1)} GB / ${(totalMem / 1024 / 1024 / 1024).toFixed(1)} GB`],
      [L.node, process.version],
    ];
    return new AIRich(sock)
      .setTitle(fill(TEXT.title, { botName: brand.name }))
      .addText(fill(TEXT.intro, { speed }))
      .addTable([[TEXT.labels.metric, TEXT.labels.value], ...rows])
      .addTip(fill(TEXT.tip, { botName: brand.name }))
      .setFooter(TEXT.footer)
      .send(m.from, { quoted: m });
  },
};
