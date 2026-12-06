/**
 * dashboardhtml.js — .dashboardhtml — live runtime as one ALPHA-style HTML sheet.
 *
 * The same chrome as .alpha and .htmlmenu (src/lib/htmlCard.js → htmlShell),
 * so the owner has one visual language across cards: full-height screen, grid
 * mask, oversized verdict, one panel of facts, a pressure bar, footer.
 *
 * Numbers come from the same sources /api/health reads — process uptime and
 * memory, the plugin registry, the plugin stats and the database — so the card
 * and the endpoint cannot tell different stories.
 *
 * Owner only: it names the bot's own JID and database size.
 *
 * Usage: .dashboardhtml
 */
import os from 'node:os';
import { client } from '../../core/client.js';
import { db } from '../../database/db.js';
import brand from '../../../config/brand.js';
import { sendHtmlCard, htmlShell } from '../../lib/htmlCard.js';
import { formatUptime } from '../../lib/utils.js';

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const mb = (n) => Math.round(n / 1024 / 1024);

function readRuntime(sock) {
  const mem = process.memoryUsage();
  const total = os.totalmem();
  const used = total - os.freemem();
  const stats = client.getPluginStats?.() || {};
  const values = Object.values(stats);

  return {
    uptime: formatUptime(process.uptime()),
    rss: mb(mem.rss),
    heapPct: Math.round((mem.heapUsed / mem.heapTotal) * 100),
    ramPct: total ? Math.round((used / total) * 100) : 0,
    ramUsed: mb(used),
    ramTotal: mb(total),
    commands: client.commands?.size || 0,
    aliases: client.aliases?.size || 0,
    executions: values.reduce((sum, s) => sum + (s?.executions || 0), 0),
    errors: values.reduce((sum, s) => sum + (s?.errors || 0), 0),
    users: Object.keys(db?.data?.users || {}).length,
    groups: Object.keys(db?.data?.groups || {}).length,
    cpu: (os.cpus()[0]?.model || 'CPU').trim().slice(0, 26),
    node: process.version,
    connected: !!sock?.user?.id,
    botId: String(sock?.user?.id || '').split('@')[0].split(':')[0] || '—',
    platform: process.platform,
  };
}

function dashboardHTML(r) {
  const rows = [
    ['Connection', r.connected ? 'connected' : 'offline'],
    ['Bot', r.botId],
    ['Uptime', r.uptime],
    ['Commands', `${r.commands} · ${r.aliases} aliases`],
    ['Executions', `${r.executions.toLocaleString()} · ${r.errors} errors`],
    ['Users', String(r.users)],
    ['Groups', String(r.groups)],
    ['Heap', `${r.heapPct}%`],
    ['Processor', r.cpu],
    ['Node', `${r.node} · ${r.platform}`],
  ]
    .map(([k, v]) => `<div class="row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`)
    .join('');

  const tone = r.connected ? 'ok' : 'bad';

  return htmlShell({
    eyebrow: 'Runtime · live from the host',
    title: r.connected ? 'All systems<br>nominal.' : 'Not<br>connected.',
    lead: `Read off the running process, the same values <em>/api/health</em> reports — uptime, pressure, registry and traffic in one place.`,
    live: r.connected ? 'OPERATIONAL' : 'OFFLINE',
    liveTone: tone,
    body: `<section class="panel"><h2>Runtime</h2>${rows}</section>
      <div class="barRow"><span>Memory pressure</span><b>${r.ramPct}%</b></div>
      <div class="bar"><div class="fill" style="width:${r.ramPct}%"></div></div>
      <div class="chips">
        <span class="chip"><b>${r.ramUsed}</b> / ${r.ramTotal} MB</span>
        <span class="chip"><b>${r.rss}</b> MB rss</span>
        <span class="chip">v${esc(brand.version)}</span>
      </div>`,
    footerLeft: `${esc(brand.name)} · ${esc(r.uptime)}`,
    footerRight: '/api/health',
    footerHref: '',
    minHeight: 680,
  });
}

export default {
  name: 'dashboardhtml',
  aliases: ['htmldash', 'dashhtml'],
  category: 'owner',
  description: '📊 Live bot dashboard as a full-height HTML sheet.',
  permissions: { owner: true },
  cooldown: 5000,
  execute: async ({ sock, m }) => {
    try {
      const runtime = readRuntime(sock);
      const html = dashboardHTML(runtime);

      const result = await sendHtmlCard(sock, m.from, {
        html,
        title: 'Dashboard',
        fallbackText: [
          `📊 *${brand.name} — dashboard*`,
          '',
          `Connection : ${runtime.connected ? 'connected' : 'offline'}`,
          `Uptime     : ${runtime.uptime}`,
          `Commands   : ${runtime.commands} (${runtime.aliases} aliases)`,
          `Executions : ${runtime.executions} · errors ${runtime.errors}`,
          `Users      : ${runtime.users} · groups ${runtime.groups}`,
          `Memory     : ${runtime.ramUsed}/${runtime.ramTotal} MB (${runtime.ramPct}%)`,
          `Node       : ${runtime.node}`,
        ].join('\n'),
      });

      if (!result.ok) {
        console.warn('[dashboardhtml] card relay failed, text fallback sent:', result.error);
      }
      return result;
    } catch (err) {
      console.error('[dashboardhtml]', err.message);
      return await m.reply.error(`Could not build the dashboard card: ${err.message}`);
    }
  },
};
