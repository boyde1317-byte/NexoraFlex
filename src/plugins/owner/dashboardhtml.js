/**
 * dashboardhtml.js — .dashboardhtml — live bot dashboard as an in-chat HTML card.
 *
 * The second caller of `sendHtmlCard()` (src/lib/htmlCard.js) and the reason it
 * exists: a dashboard is the natural mini-app for this transport. Everything
 * here is read-only telemetry pulled from the same sources `/api/health` uses,
 * so the card and the health endpoint can never disagree.
 *
 * Owner-only: it names the paired number, memory pressure and command counters.
 *
 * Usage: .dashboardhtml
 */
import crypto from 'crypto';
import { client } from '../../core/client.js';
import { db } from '../../database/db.js';
import { formatUptime } from '../../lib/utils.js';
import { sendHtmlCard } from '../../lib/htmlCard.js';
import brand from '../../../config/brand.js';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const accraNow = () => {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Accra',
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: 'short',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(11, 16);
  }
};

function readStats() {
  const mem = process.memoryUsage();
  const pluginStats = client.getPluginStats ? client.getPluginStats() : {};
  const totalExecutions = Object.values(pluginStats).reduce((sum, s) => sum + (s.executions || 0), 0);
  const totalErrors = Object.values(pluginStats).reduce((sum, s) => sum + (s.errors || 0), 0);
  const users = Object.values(db.data?.users || {});
  const socketUser = client.socket?.user;

  return {
    version: brand.version,
    botName: socketUser?.name || brand.name,
    number: socketUser?.id?.split(':')[0] || null,
    connected: !!socketUser,
    uptime: formatUptime(process.uptime()),
    commands: client.commands.size,
    aliases: client.aliases.size,
    executions: totalExecutions,
    errors: totalErrors,
    users: users.length,
    premium: users.filter((u) => u.premium).length,
    banned: users.filter((u) => u.banned).length,
    groups: Object.keys(db.data?.groups || {}).length,
    rssMb: Math.round(mem.rss / 1024 / 1024),
    heapPct: Math.round((mem.heapUsed / mem.heapTotal) * 100),
    heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
    heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024),
    node: process.version.replace(/^v/, ''),
    now: accraNow(),
  };
}

function buildDashboardHtml(s) {
  const tiles = [
    { label: 'Commands', value: s.commands.toLocaleString(), hint: `${s.aliases.toLocaleString()} aliases` },
    { label: 'Executions', value: s.executions.toLocaleString(), hint: `${s.errors.toLocaleString()} errors` },
    { label: 'Users', value: s.users.toLocaleString(), hint: `${s.premium} premium · ${s.banned} banned` },
    { label: 'Groups', value: s.groups.toLocaleString(), hint: 'tracked chats' },
  ]
    .map(
      (t) => `
      <div class="tile">
        <div class="tile-label">${esc(t.label)}</div>
        <div class="tile-value">${esc(t.value)}</div>
        <div class="tile-hint">${esc(t.hint)}</div>
      </div>`
    )
    .join('');

  const statusClass = s.connected ? 'ok' : 'bad';
  const statusText = s.connected ? 'CONNECTED' : 'DISCONNECTED';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(brand.name)} dashboard</title>
<style>
  :root{
    --bg:#0b0d12; --panel:#12151d; --line:#222834; --ink:#e8ecf3;
    --dim:#8b95a7; --accent:#34d399; --bad:#f87171; --brand:#7dd3fc;
  }
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;background:var(--bg);color:var(--ink);
    font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
  .wrap{padding:16px 14px 20px}
  .top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
  .brand{font-size:15px;font-weight:700;letter-spacing:.02em}
  .brand span{color:var(--brand)}
  .sub{font-size:11px;color:var(--dim);margin-top:3px;letter-spacing:.06em;text-transform:uppercase}
  .pill{display:inline-flex;align-items:center;gap:6px;padding:5px 9px;border-radius:999px;
    font-size:10px;font-weight:700;letter-spacing:.08em;border:1px solid var(--line);background:var(--panel)}
  .pill i{width:7px;height:7px;border-radius:50%;display:inline-block}
  .pill.ok{color:var(--accent);border-color:#1f4d3d}
  .pill.ok i{background:var(--accent);box-shadow:0 0 8px var(--accent)}
  .pill.bad{color:var(--bad);border-color:#4d1f1f}
  .pill.bad i{background:var(--bad)}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}
  .tile{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:11px 12px}
  .tile-label{font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--dim)}
  .tile-value{font-size:22px;font-weight:700;margin:4px 0 2px;font-variant-numeric:tabular-nums}
  .tile-hint{font-size:10px;color:var(--dim)}
  .panel{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px;margin-top:10px}
  .row{display:flex;align-items:center;justify-content:space-between;font-size:12px;padding:5px 0}
  .row + .row{border-top:1px solid rgba(34,40,52,.6)}
  .row b{font-weight:600;font-variant-numeric:tabular-nums}
  .meter{height:7px;border-radius:999px;background:#1b2130;overflow:hidden;margin-top:9px}
  .meter > i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#34d399,#7dd3fc)}
  .foot{margin-top:12px;font-size:10px;color:var(--dim);display:flex;justify-content:space-between}
  code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:var(--brand)}
</style>
</head>
<body>
  <div class="wrap">
    <div class="top">
      <div>
        <div class="brand">${esc(brand.name.split(' ')[0])} <span>${esc(brand.name.split(' ').slice(1).join(' '))}</span></div>
        <div class="sub">live dashboard · ${esc(s.now)} accra</div>
      </div>
      <div class="pill ${statusClass}"><i></i>${statusText}</div>
    </div>

    <div class="grid">${tiles}</div>

    <div class="panel">
      <div class="row"><span>Bot</span><b>${esc(s.botName)}</b></div>
      <div class="row"><span>Number</span><b>${esc(s.number || 'not paired')}</b></div>
      <div class="row"><span>Uptime</span><b>${esc(s.uptime)}</b></div>
      <div class="row"><span>Version</span><b>v${esc(s.version)}</b></div>
      <div class="row"><span>Runtime</span><b>Node ${esc(s.node)}</b></div>
    </div>

    <div class="panel">
      <div class="row"><span>Memory (rss)</span><b>${esc(s.rssMb)} MB</b></div>
      <div class="row"><span>Heap</span><b>${esc(s.heapUsedMb)} / ${esc(s.heapTotalMb)} MB · ${esc(s.heapPct)}%</b></div>
      <div class="meter"><i style="width:${Math.max(2, Math.min(100, s.heapPct))}%"></i></div>
    </div>

    <div class="foot">
      <span><code>GenAIaeacdsnwHtmlPrimitive</code></span>
      <span>read-only</span>
    </div>
  </div>
</body>
</html>`;
}

export default {
  name: 'dashboardhtml',
  aliases: ['htmldash', 'dashhtml'],
  category: 'owner',
  description: '📊 Live bot dashboard as an in-chat HTML card (GenAIaeacdsnwHtmlPrimitive). Usage: .dashboardhtml',
  permissions: { owner: true },
  cooldown: 5000,
  execute: async ({ sock, m }) => {
    const stats = readStats();

    try {
      const result = await sendHtmlCard(sock, m.from, {
        html: buildDashboardHtml(stats),
        title: `${brand.name} · Dashboard`,
        fallbackText: [
          `📊 *${brand.name} — dashboard*`,
          ``,
          `▸ Status    : ${stats.connected ? '✅ connected' : '❌ disconnected'}`,
          `▸ Uptime    : ${stats.uptime}`,
          `▸ Commands  : ${stats.commands} (${stats.aliases} aliases)`,
          `▸ Users     : ${stats.users} · Groups: ${stats.groups}`,
          `▸ Memory    : ${stats.rssMb} MB rss · heap ${stats.heapPct}%`,
          `▸ Executions: ${stats.executions} · errors ${stats.errors}`,
        ].join('\n'),
        quoted: m,
        responseId: crypto.randomUUID(),
      });

      console.log(
        `[dashboardhtml] ${result.plain ? 'plain fallback' : 'html card'} ${Math.round(result.bytes / 1024)} KB id=${result.responseId}`
      );
    } catch (err) {
      await m.reply.error(`Dashboard card failed: ${err.message}`);
    }
  },
};
