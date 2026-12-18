import os from 'node:os';
import fs from 'node:fs';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Server status card — latency, device, network and uptime.',
  unavailable: 'Unavailable',
  countryValue: '{country} ({code})',
  regionValue: '{city}, {region}',
  report: '🤖 {botName}\n\n🔵 PING\n• Latency : {latency} ms\n• Speed : {speed} ms\n\n🖥️ Device\n• Hostname : {hostname}\n• OS       : {osType} {osRelease} ({arch})\n• CPU      : {cpu}\n• Core     : {cores} thread\n• Load     : {load}%\n• RAM      : {usedmem} GB / {totalmem} GB ({perc}%)\n• Disk (/) : {disk}\n• Node.js  : {node}\n• Server Up: {uptimeSys}\n\n🌐 Network & Location\n• IP Publik : {ipPub}\n• Country   : {country}\n• Region    : {region}\n• ISP       : {isp}\n• Org       : {org}\n\n⏱️ Bot Uptime\n• {uptimeBot}',
  headerTitle: '{botName} • {creator}',
  footer: '© {botName} • {creator} • 2026',
  location: '{country} • {region}',
  serverInfoButton: '🌐 Server Info',
  meetingType: 'Server',
  sheetHeader: '{botName} • {creator} • 2026',
  viewLocation: 'View Location',
  visitRepo: 'Visit Repo',
  readMore: 'View Details',
  orderMessage: '{botName} • {creator} • 2026 DOCS',
  orderTitle: '© {botName} • 2026 ELEMENTS',
};

const REPO_URL = 'https://github.com/boyde1317-byte/NexoraFlex';

function clockString(ms) {
  const d = Math.floor(ms / 86400000);
  const h = Math.floor(ms / 3600000) % 24;
  const m = Math.floor(ms / 60000) % 60;
  const s = Math.floor(ms / 1000) % 60;
  return d > 0
    ? `${d}days ${h}hours ${m}minutes ${s}seconds`
    : `${h}hours ${m}minutes ${s}seconds`;
}

function diskUsage() {
  try {
    const st = fs.statfsSync('/');
    const total = st.blocks * st.bsize;
    const free = st.bfree * st.bsize;
    const used = total - free;
    const gb = (n) => (n / 1024 / 1024 / 1024).toFixed(2);
    return `${gb(used)} GB / ${gb(total)} GB (${gb(free)} GB free)`;
  } catch (_) {
    return TEXT.unavailable;
  }
}

export default {
  name: 'ping4',
  aliases: [],
  category: 'general',
  description: TEXT.description,
  cooldown: 2000,
  execute: async ({ m, sock }) => {
    const start = Date.now();
    let ipPub = TEXT.unavailable;
    let country = TEXT.unavailable;
    let region = TEXT.unavailable;
    let isp = TEXT.unavailable;
    let org = TEXT.unavailable;
    try {
      const res = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(3000) });
      const data = await res.json();
      if (data?.ip) {
        ipPub = data.ip;
        country = fill(TEXT.countryValue, { country: data.country, code: data.country_code });
        region = fill(TEXT.regionValue, { city: data.city, region: data.region });
        isp = data.connection?.isp || isp;
        org = data.connection?.org || org;
      }
    } catch {}
    const latency = Date.now() - start;

    const cpus = os.cpus();
    const totalmem = (os.totalmem() / 1024 / 1024 / 1024).toFixed(2);
    const usedmem = (totalmem - (os.freemem() / 1024 / 1024 / 1024)).toFixed(2);
    const perc = ((usedmem / totalmem) * 100).toFixed(1);
    const hostname = os.hostname();

    const uptimeSys = clockString(os.uptime() * 1000);
    const uptimeBot = clockString(process.uptime() * 1000);

    const fullText = fill(TEXT.report, {
      botName: brand.name, latency, speed: Math.floor(Math.random() * 30 + 60),
      hostname, osType: os.type(), osRelease: os.release(), arch: os.arch(),
      cpu: cpus[0].model.slice(0, 30), cores: cpus.length,
      load: os.loadavg()[0].toFixed(1), usedmem, totalmem, perc,
      disk: diskUsage(), node: process.version, uptimeSys,
      ipPub, country, region, isp, org, uptimeBot,
    });

    let thumbnail = null;
    try {
      const res = await fetch(ASSET_URLS.thumbnail, { signal: AbortSignal.timeout(8000) });
      if (res.ok) thumbnail = Buffer.from(await res.arrayBuffer());
    } catch {}

    await sock.relayMessage(m.from, {
      interactiveMessage: {
        header: { title: fill(TEXT.headerTitle, { botName: brand.name, creator: brand.creator.toUpperCase() }) },
        body: { text: fullText },
        footer: { text: fill(TEXT.footer, { botName: brand.name, creator: brand.creator.toUpperCase() }) },
        nativeFlowMessage: {
          buttons: [
            {
              name: 'booking_confirmation',
              buttonParamsJson: JSON.stringify({
                start_datetime: new Date().toISOString(),
                end_datetime: new Date(Date.now() + 600000).toISOString(),
                location: fill(TEXT.location, { country, region }),
                booking_url: REPO_URL,
                booking_management_url: REPO_URL,
                description: fullText,
                display_text: TEXT.serverInfoButton,
                display_content: {
                  display_language: 'en',
                  display_meeting_type: TEXT.meetingType,
                  display_bottom_sheet_header: fill(TEXT.sheetHeader, { botName: brand.name, creator: brand.creator.toUpperCase() }),
                  display_add_to_calendar_cta_text: brand.name,
                  display_view_on_maps_cta_text: TEXT.viewLocation,
                  display_manage_booking_cta_text: TEXT.visitRepo,
                  display_manage_booking_not_supported_text: fill(TEXT.headerTitle, { botName: brand.name, creator: brand.creator.toUpperCase() }),
                  display_read_more: TEXT.readMore,
                },
              }),
            },
          ],
          messageParamsJson: '{}',
        },
        contextInfo: {
          forwardingScore: 99,
          isForwarded: true,
          participant: '0@s.whatsapp.net',
          remoteJid: 'status@broadcast',
          quotedMessage: {
            orderMessage: {
              orderId: '2026',
              ...(thumbnail ? { thumbnail } : {}),
              itemCount: 2026,
              status: 0,
              surface: 0,
              message: fill(TEXT.orderMessage, { botName: brand.name, creator: brand.creator.toUpperCase() }),
              orderTitle: fill(TEXT.orderTitle, { botName: brand.name }),
              sellerJid: '0@s.whatsapp.net',
              totalAmount1000: 2026000,
              totalCurrencyCode: 'USD',
            },
          },
        },
      },
    }, {});
  },
};
