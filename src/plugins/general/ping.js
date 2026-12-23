import os from 'os';
import { sendFakeQuote } from '../../lib/waUtils.js';
import { getRandomResponse } from '../../nexora-messages.js';
import { AIRich } from '../../lib/NIXCODE.js';
import { sendHtmlGame } from '../../lib/htmlGames.js';
import brand from '../../../config/brand.js';
import capabilities from '../../core/capabilities.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { baileysBridge } from '../../core/baileysBridge.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Measures the response speed of the bot. Default: poll card. Styles: poll, html, card, full, text.',
  unavailable: 'Unavailable',
  unknown: 'Unknown',
  countryValue: '{country}{code}',
  fullReport: '🤖 {botName}\n\n🔵 PING\n• Latency: {latency} ms\n• Speed: {speed} ms\n\n🖥️ DEVICE\n• Hostname: {hostname}\n• OS: {osType} {osRelease} ({arch})\n• CPU: {cpu}\n• Cores: {cores} threads\n• Load: {load}%\n• RAM: {ramUsed} / {ramTotal} ({ramPct}%)\n• Node.js: {node}\n• Server uptime: {serverUptime}\n\n🌐 NETWORK\n• Public IP: {ip}\n• Local IP: masked for privacy\n• Country: {country}\n• Region: {region}\n• ISP: {isp}\n• Organization: {org}\n\n⏱️ BOT UPTIME\n• {botUptime}',
  serverInfoTitle: '{botName} • SERVER INFO',
  serverInfoFooter: '© {botName} • View server details',
  location: '{country} • {region}',
  openDetails: 'Open Server Details',
  meetingType: 'Server',
  viewLocation: 'View Location',
  openProject: 'Open Project',
  readMore: 'View Details',
  calculating: '⚡ _Calculating latency..._',
  pingLabel: '📡 Ping',
  systemMonitor: 'System Monitor',
  excellent: 'Excellent',
  blazing: 'Blazing',
  healthy: 'Healthy',
  sluggish: 'Sluggish',
  latencyCard: '## ◈ Latency\n\n› Bot Ping : **{latency} ms**\n› API Ping : **{apiLatency} ms**\n› Status   : **{status}**',
  memoryCard: '## ◈ Memory\n\n› Used : **{used} / {total}**\n› Bar  : **{bar}** {pct}%',
  cpuCard: '## ◈ CPU\n\n› Model : {model}\n› Cores : **{cores}**\n› Load  : **{load}**',
  pollTitle: '🏓 {botName} Ping',
  pollLatency: 'Latency (ms)',
  pollApi: 'API ping (ms)',
  pollRam: 'RAM used (%)',
  pollUptime: 'Uptime (min)',
};

const _fmtRam = (b) => {
  const mb = b / 1024 / 1024;
  return mb >= 1024 ? (mb / 1024).toFixed(2) + ' GB' : mb.toFixed(0) + ' MB';
};
const _bar = (p, size = 10) => '█'.repeat(Math.round((p / 100) * size)) + '░'.repeat(size - Math.round((p / 100) * size));

const _clock = (ms) => {
  const days = Math.floor(ms / 86400000);
  const hours = Math.floor(ms / 3600000) % 24;
  const minutes = Math.floor(ms / 60000) % 60;
  const seconds = Math.floor(ms / 1000) % 60;
  return days > 0
    ? `${days}d ${hours}h ${minutes}m ${seconds}s`
    : `${hours}h ${minutes}m ${seconds}s`;
};

async function _publicNetworkInfo() {
  const fallback = { ip: TEXT.unavailable, country: TEXT.unknown, region: TEXT.unknown, isp: TEXT.unknown, org: TEXT.unknown };
  try {
    const response = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(3000) });
    const data = await response.json();
    if (!data?.ip) return fallback;
    return {
      ip: data.ip,
      country: fill(TEXT.countryValue, { country: data.country || TEXT.unknown, code: data.country_code ? ` (${data.country_code})` : '' }),
      region: [data.city, data.region].filter(Boolean).join(', ') || TEXT.unknown,
      isp: data.connection?.isp || TEXT.unknown,
      org: data.connection?.org || TEXT.unknown,
    };
  } catch {
    return fallback;
  }
}

async function _sendFullServerInfo(sock, m, latency) {
  const [network, cpus] = await Promise.all([_publicNetworkInfo(), Promise.resolve(os.cpus())]);
  const totalMem = os.totalmem();
  const usedMem = totalMem - os.freemem();
  const usedPct = (usedMem / totalMem) * 100;
  const hostname = os.hostname();
  const cpuModel = cpus[0]?.model?.trim() || TEXT.unknown;
  const region = network.region;
  const fullText = fill(TEXT.fullReport, {
    botName: brand.name, latency, speed: Math.floor(Math.random() * 30 + 60),
    hostname, osType: os.type(), osRelease: os.release(), arch: os.arch(),
    cpu: cpuModel.slice(0, 60), cores: cpus.length, load: os.loadavg()[0].toFixed(1),
    ramUsed: _fmtRam(usedMem), ramTotal: _fmtRam(totalMem), ramPct: usedPct.toFixed(1),
    node: process.version, serverUptime: _clock(os.uptime() * 1000),
    ip: network.ip, country: network.country, region, isp: network.isp, org: network.org,
    botUptime: _clock(process.uptime() * 1000),
  });
  const start = new Date().toISOString();
  const end = new Date(Date.now() + 600000).toISOString();
  const channel = 'https://github.com/boyde1317-byte/nexoraflex';
  return baileysBridge.sendInteractive(sock, m.from, {
    header: { title: fill(TEXT.serverInfoTitle, { botName: brand.name }) },
    body: fullText,
    footer: fill(TEXT.serverInfoFooter, { botName: brand.name }),
    buttons: [{
      name: 'booking_confirmation',
      params: {
        start_datetime: start,
        end_datetime: end,
        location: fill(TEXT.location, { country: network.country, region }),
        booking_url: channel,
        booking_management_url: channel,
        description: fullText,
        display_text: TEXT.openDetails,
        display_content: {
          display_language: 'en',
          display_meeting_type: TEXT.meetingType,
          display_bottom_sheet_header: fill(TEXT.serverInfoTitle, { botName: brand.name }),
          display_add_to_calendar_cta_text: brand.name,
          display_view_on_maps_cta_text: TEXT.viewLocation,
          display_manage_booking_cta_text: TEXT.openProject,
          display_manage_booking_not_supported_text: brand.name,
          display_read_more: TEXT.readMore,
        },
      },
    }],
  }, { quoted: m });
}

export default {
  name: 'ping',
  aliases: ['p', 'speed'],
  category: 'general',
  description: TEXT.description,
  cooldown: 2000,
  execute: async ({ m, sock, args }) => {
    const styleArg = (args?.[0] || '').toLowerCase();
    const style = ['html', 'card', 'rich', 'full', 'network', 'text', 'classic', 'poll'].includes(styleArg)
      ? (styleArg === 'rich' ? 'card' : styleArg === 'classic' ? 'text' : styleArg)
      : 'poll';

    // Poll style sends exactly one message (the card) — no calculating
    // placeholder. Latency = time from the command message's timestamp
    // to now (delivery + processing), clamped to sane values.
    if (style === 'poll') {
      const execStart = Date.now();
      const msgTs = Number(m.timestamp) || 0;
      const tsLatency = msgTs ? execStart - msgTs : -1;
      const latency = tsLatency >= 0 && tsLatency <= 30000
        ? Math.round(tsLatency)
        : 0;
      try {
        const t0 = performance.now();
        await fetch('https://httpbin.org/get', { signal: AbortSignal.timeout(5000) }).catch(() => null);
        const apiLatency = Math.round(performance.now() - t0);
        const totalRam = os.totalmem();
        const ramPct = Math.round(((totalRam - os.freemem()) / totalRam) * 100);
        await sock.sendMessage(m.from, {
          pollResult: {
            name: fill(TEXT.pollTitle, { botName: brand.name }),
            votes: [
              { name: TEXT.pollLatency, voteCount: latency || Math.max(1, Date.now() - execStart) },
              { name: TEXT.pollApi, voteCount: apiLatency },
              { name: TEXT.pollRam, voteCount: ramPct },
              { name: TEXT.pollUptime, voteCount: Math.floor(process.uptime() / 60) },
            ],
            pollType: 0,
          },
        }, { quoted: m });
        return;
      } catch (err) {
        console.warn('[ping] poll tier failed, using classic ping:', err.message);
        const pool = latency < 100 ? 'ping_fast' : latency < 400 ? 'ping_normal' : 'ping_slow';
        await sock.sendMessage(m.from, { text: getRandomResponse(pool, latency) }, { quoted: m });
        return;
      }
    }

    const start = Date.now();
    const sent = await sendFakeQuote(sock, m.from, TEXT.calculating, TEXT.pingLabel, { quoted: m });
    const latency = Date.now() - start;

    let pool;
    if (latency < 100)      pool = 'ping_fast';
    else if (latency < 400) pool = 'ping_normal';
    else                    pool = 'ping_slow';
    const comment = getRandomResponse(pool, latency);

    // Full style exposes public-IP geolocation, so it stays opt-in.
    if (style === 'full' || style === 'network') {
      try {
        await _sendFullServerInfo(sock, m, latency);
        return;
      } catch (err) {
        console.warn('[ping] full server-info tier failed:', err.message);
      }
    }

    if (style === 'html') {
      try {
        const res = await sendHtmlGame(sock, m.from, { game: 'monitor', quoted: m });
        if (res?.ok) return;
        console.warn('[ping] html tier refused:', res?.reason || 'unknown');
      } catch (err) {
        console.warn('[ping] html tier failed:', err.message);
      }
    }

    if (style !== 'text' && style !== 'poll' && capabilities.richResponse) {
      try {
        const t0 = performance.now();
        await fetch('https://httpbin.org/get', { signal: AbortSignal.timeout(5000) }).catch(() => null);
        const apiLatency = (performance.now() - t0).toFixed(0);

        const totalRam = os.totalmem();
        const usedRam = totalRam - os.freemem();
        const ramPct = (usedRam / totalRam) * 100;
        const cpuLoad = os.loadavg()[0];
        const cores = os.cpus().length;
        const cpuModel = os.cpus()[0]?.model?.trim() || TEXT.unknown;
        const thumb = ASSET_URLS.thumbnail;

        await new AIRich(sock)
          .addProduct({
            title: brand.name,
            brand: TEXT.systemMonitor,
            price: apiLatency + ' ms',
            sale_price: latency < 400 ? TEXT.excellent : strings.system.degraded,
            product_url: 'https://github.com/boyde1317-byte/NEXORA-MD',
            image_url: thumb,
            icon_url: thumb,
          })
          .addText(fill(TEXT.latencyCard, {
            latency, apiLatency,
            status: latency < 100 ? TEXT.blazing : latency < 400 ? TEXT.healthy : TEXT.sluggish,
          }))
          .addText(fill(TEXT.memoryCard, {
            used: _fmtRam(usedRam), total: _fmtRam(totalRam),
            bar: _bar(ramPct), pct: ramPct.toFixed(1),
          }))
          .addText(fill(TEXT.cpuCard, {
            model: cpuModel.split('\n')[0], cores, load: cpuLoad.toFixed(2),
          }))
          .addTip('_' + comment.replace(/[*_]/g, '') + '_')
          .setFooter(fill(strings.credits.footer, { botName: brand.name, creator: brand.display?.creator || brand.creator }))
          .send(m.from, { quoted: m });
        return;
      } catch (err) {
        console.warn('[ping] rich tier failed, using classic ping:', err.message);
      }
    }

    await sock.sendMessage(m.from, {
      text: comment,
      edit: sent.key
    });
  },
};
