import os from 'os';
import { performance } from 'perf_hooks';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Show live server and bot status (uptime, CPU, RAM, Node).',
  unknown: 'Unknown',
  report: '🏓 Response Speed: {speed}ms\n⏱️ Bot Uptime: {uptimeBot}\n🌐 Server Uptime: {uptimeServer}\n💻 System: {platform} • Node {nodev}\n🧬 Kernel: {kernel} • {arch}\n🖥️ CPU: {cpus}\n📊 Load: {load}\n🧠 Bot RAM: {ramUsage}MB • Heap: {heap}MB\n🗄️ Server RAM: {usedmem}GB / {totalmem}GB\n💾 Copyright: {botName}',
};

export default {
  name: 'server2',
  aliases: [],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m }) => {
    const old = performance.now();
    await new Promise((resolve) => setTimeout(resolve, 10));
    const speed = (performance.now() - old).toFixed(2);

    const uptimeBot = clockString(process.uptime() * 1000);
    const uptimeServer = clockString(os.uptime() * 1000);
    const totalmem = (os.totalmem() / 1024 / 1024 / 1024).toFixed(1);
    const freemem = (os.freemem() / 1024 / 1024 / 1024).toFixed(1);
    const usedmem = (totalmem - freemem).toFixed(1);
    const cpus = os.cpus()[0]?.model || TEXT.unknown;
    const platform = os.platform();
    const arch = os.arch();
    const nodev = process.version;
    const ramUsage = (process.memoryUsage().rss / 1024 / 1024).toFixed(0);
    const heap = (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(0);

    const teks = fill(TEXT.report, {
      speed, uptimeBot, uptimeServer, platform, nodev,
      kernel: os.release(), arch, cpus,
      load: os.loadavg().map((v) => v.toFixed(2)).join(' '),
      ramUsage, heap, usedmem, totalmem, botName: brand.name,
    });

    await m.reply(teks);
  },
};

function clockString(ms) {
  const h = Number.isNaN(ms) ? '--' : Math.floor(ms / 3600000);
  const m = Number.isNaN(ms) ? '--' : Math.floor(ms / 60000) % 60;
  const s = Number.isNaN(ms) ? '--' : Math.floor(ms / 1000) % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}
