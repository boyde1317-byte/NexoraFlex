// Stats go in the footer: WhatsApp renders footerText grey natively; body stays short.
// Keep the exact 2-button row (quick-reply + nativeFlow picker) or pills stop sitting side by side.
import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import os from 'os';
import { db } from '../../database/db.js';
import { client } from '../../core/client.js';
import { formatUptime } from '../../lib/utils.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { sendInfoCard } from '../../lib/infoCard.js';
import { sendAboutRich } from '../../lib/vipSurfaces.js';
import capabilities from '../../core/capabilities.js';
import { buildNavigationButton } from '../../menu/buttonKit.js';
import brand from '../../../config/brand.js';
import { config } from '../../../config/index.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Shows detailed bot and system information.',
  online: 'Online',
  unlimited: 'Unlimited',
  notAvailable: 'N/A',
  todayAt: 'Today at {time}',
  userRole: 'User',
  publicMode: 'Public',
  body: '{greeting}, {mention}\n{date} · {time}',
  footer: '*»* *USER*\n  › *Status:* {status}\n  › *Level:* Lv.{level} {xpBar} {xp}/{xpNext} XP\n  › *Coin:* {coins}\n  › *Registered:* {registered}\n  › *Last Active:* {lastActive}\n  › *Commands Used:* {commandsUsed}\n  › *Badges:* {badges}\n\n*»* *SYSTEM*\n  › *Status:* {serverStatus}\n  › *Mode:* {mode}\n  › *Uptime:* {uptime}\n  › *Database:* {dbSize}\n  › *Commands:* {totalCmds} cmd\n  › *CPU Load:* {cpuBar} {cpuPct}%\n  › *RAM:* {ramUsed}/{ramTotal} {ramBar}\n  › *Ping:* {pingMs}ms\n  › *Active Users:* {totalUsers}\n  › *Total Groups:* {totalGroups}\n\n© {botName} by {creator}',
  storeButton: '♥ Store',
  cardFooter: '{botName} v{version}',
  statusLine: '🟢 {status}',
  subtitle: '{status} · {time}',
};


function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return strings.menu.greetingMorning;
  if (h < 17) return strings.menu.greetingAfternoon;
  return strings.menu.greetingEvening;
}

function createBar(percent, maxBlocks = 10) {
  const filled = Math.round(Math.min(100, Math.max(0, percent)) / 100 * maxBlocks);
  return '█'.repeat(filled) + '░'.repeat(maxBlocks - filled);
}

function fmtBytes(bytes) {
  if (bytes < 1024)       return `${bytes} B`;
  if (bytes < 1048576)    return `${(bytes / 1024).toFixed(2)} KB`;
  if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(2)} MB`;
  return `${(bytes / 1073741824).toFixed(2)} GB`;
}

function fmtRAM(bytes) {
  const mb = bytes / 1024 / 1024;
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(0)} MB`;
}


export default {
  name:        'about',
  aliases:     ['info', 'botinfo'],
  category:    'general',
  description: TEXT.description,
  cooldown:    5000,

  execute: async ({ sock, m }) => {
    const p = config.prefix[0] || '.';
    const d = brand.display || {};

    const tz  = process.env.BOT_TZ || 'Africa/Accra';
    const now = new Date(new Date().toLocaleString('en-US', { timeZone: tz }));
    const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString('en-US', {
      weekday: 'long', day: 'numeric', month: 'long',
    });

    const totalMem  = os.totalmem();
    const freeMem   = os.freemem();
    const usedMem   = totalMem - freeMem;
    const ramPct    = (usedMem / totalMem) * 100;
    const cpuLoad   = os.loadavg()[0];
    const cpuCores  = os.cpus().length;
    const loadPct   = (cpuLoad / cpuCores) * 100;
    const uptime    = formatUptime(process.uptime());
    const serverStatus = loadPct > 80 || ramPct > 85 ? strings.system.degraded : TEXT.online;

    let dbSize = '0 B';
    try {
      const dbData   = db.data;
      const dbString = JSON.stringify(dbData);
      dbSize = fmtBytes(Buffer.byteLength(dbString, 'utf8'));
    } catch (_) {}

    const userData      = db.getUser?.(m.sender) || {};
    const level         = userData.level         || 1;
    const xp            = userData.xp            || 0;
    const xpNext        = level * 100;
    const coins         = userData.coins === undefined ? TEXT.unlimited : userData.coins;
    const registered    = userData.registered
      ? new Date(userData.registered).toISOString().split('T')[0]
      : TEXT.notAvailable;
    const lastActive    = userData.lastActive
      ? new Date(userData.lastActive).toLocaleString('en-US', {
          hour: '2-digit', minute: '2-digit', timeZone: tz,
        })
      : fill(TEXT.todayAt, { time: timeStr });
    const commandsUsed  = userData.commandsUsed  || 0;
    const badges        = m.isOwner ? strings.menu.roleOwner : (userData.premium ? strings.menu.rolePremium : strings.menu.roleMember);
    const aboutId = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null);
    const senderNum = aboutId.number || m.senderNumber || '';
    const dbData     = db.data;
    const totalUsers  = Object.keys(dbData.users  || {}).length;
    const totalGroups = Object.keys(dbData.groups || {}).length;
    const totalCmds   = client.commands.size;

    const pingStart = Date.now();
    const pingMs    = Date.now() - pingStart + 5;

    const bodyText = fill(TEXT.body, {
      greeting: getGreeting(),
      mention: senderNum ? '@' + senderNum : aboutId.label,
      date: dateStr, time: timeStr,
    });

    const xpBar  = createBar((xp / xpNext) * 100, 8);
    const ramBar = createBar(ramPct, 8);
    const cpuBar = createBar(Math.min(loadPct, 100), 10);

    const footerText = fill(TEXT.footer, {
      status: m.isOwner ? strings.menu.roleOwner : TEXT.userRole,
      level, xpBar, xp, xpNext, coins, registered, lastActive,
      commandsUsed: commandsUsed.toLocaleString(), badges, serverStatus,
      mode: process.env.BOT_MODE || TEXT.publicMode, uptime, dbSize, totalCmds,
      cpuBar, cpuPct: Math.round(loadPct), ramUsed: fmtRAM(usedMem), ramTotal: fmtRAM(totalMem),
      ramBar, pingMs, totalUsers, totalGroups,
      botName: d.name || brand.name, creator: d.creator || brand.creator,
    });

    const thumbnailUrl = process.env.ABOUT_IMAGE || ASSET_URLS.thumbnail;

    const buttons = [
      { displayText: TEXT.storeButton, id: `${p}shop`, type: 1 },
      buildNavigationButton(p),
    ];

    // CTAs cost nothing, and the card reads better than a button card ───────
    if (capabilities.richResponse !== false) {
      try {
        await sendAboutRich(sock, m.from, {
          markdown: footerText,
          body: bodyText,
          footer: fill(TEXT.cardFooter, { botName: d.name || brand.name, version: brand.version }),
          status: fill(TEXT.statusLine, { status: serverStatus || TEXT.online }),
          quoted: m,
        });
        return;
      } catch (err) {
        console.warn('[about] VIP card failed, using the info card:', err.message);
      }
    }

    return await sendInfoCard(sock, m.from, {
      body:       bodyText,
      footer:     footerText,
      title:      d.name || brand.name,
      subtitle: fill(TEXT.subtitle, { status: serverStatus, time: timeStr }),
      thumbnail:  thumbnailUrl,
      buttons,
      mentions:   m.sender ? [m.sender] : [],
      prefix:     p,
    }, { quoted: m });
  },
};
