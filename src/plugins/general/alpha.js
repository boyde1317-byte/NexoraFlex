/**
 * alpha.js — .alpha — moonson's portfolio and live system status as one
 * GenAI HTML sheet.
 *
 * The page content is the portfolio plugin's own HTML: buildProfileHTML() and
 * buildProjectsHTML() are imported from ./portfolio.js rather than copied, so
 * .alpha and .portfolio can never drift apart. The third tab (System) is the
 * part the portfolio does not cover — uptime, memory, latency and database
 * counts read live off the host.
 *
 * Ported from the ALPHA 3D plugin (plugins/alpha-3d.js, "الحقوق لـ ALPHA
 * والمطور يوسف السلطان"). The original hand-rolled the botForwardedMessage
 * envelope and used Math.random() for its ping; this build goes through
 * src/lib/genaiRich.js so the envelope, proof and text fallback are shared,
 * and the latency is a real w:p round trip (shown as "—" when the host does
 * not answer it).
 */
import os from 'node:os';
import {
  sendGenAICard,
  buttonSheetScreen,
  tab,
  section,
  primitives,
} from '../../lib/genaiRich.js';
import {
  PORTFOLIO_URL,
  buildProfileHTML,
  buildProjectsHTML,
} from './portfolio.js';

const TRUSTED_SOURCES = ['moonson-portfolio.fly.dev', 'github.com', 't.me'];

/** Round trip of a WhatsApp w:p ping, or null when the server does not reply. */
async function measureLatency(sock) {
  const started = Date.now();
  try {
    await sock.query({
      tag: 'iq',
      attrs: { to: '@s.whatsapp.net', type: 'get', xmlns: 'w:p' },
    });
    return Date.now() - started;
  } catch {
    return null;
  }
}

function formatUptime(seconds) {
  const h = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const s = String(Math.floor(seconds % 60)).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function buildSystemHTML({ uptime, ramUsedMb, ramTotalMb, ramPercent, latency, users, chats, cpu, node }) {
  const rows = [
    ['Processor', cpu],
    ['Memory', `${ramUsedMb} / ${ramTotalMb} MB`],
    ['Uptime', uptime],
    ['Latency', latency == null ? '—' : `${latency} ms`],
    ['Users', String(users)],
    ['Chats', String(chats)],
    ['Node', node],
  ];

  const rowHTML = rows
    .map(([label, value]) => `<div class="row"><span>${label}</span><b>${value}</b></div>`)
    .join('');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
*{box-sizing:border-box}body{margin:0;background:#08090b;color:#eef1f0;font:13px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.screen{position:relative;max-width:640px;min-height:600px;margin:auto;padding:22px 18px 18px;overflow:hidden;background:radial-gradient(ellipse at 82% 0%,rgba(52,211,153,.16),transparent 42%),radial-gradient(ellipse at 8% 82%,rgba(245,176,76,.07),transparent 40%),#08090b}.grid{position:absolute;inset:0;pointer-events:none;opacity:.22;background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);background-size:36px 36px;mask-image:linear-gradient(to bottom,black,transparent 92%)}.content{position:relative;z-index:1}.top{display:flex;align-items:center;justify-content:space-between;margin-bottom:26px}.brand{display:flex;align-items:center;gap:10px;font-weight:800}.mark{width:34px;height:34px;display:grid;place-items:center;border:1px solid rgba(52,211,153,.4);border-radius:11px;color:#34d399;background:rgba(52,211,153,.08);font-size:16px}.live{display:flex;align-items:center;gap:7px;padding:5px 11px;border:1px solid rgba(52,211,153,.26);border-radius:99px;color:#6ee7b7;background:rgba(52,211,153,.07);font-size:10px;font-weight:800}.dot{width:7px;height:7px;border-radius:50%;background:#34d399;box-shadow:0 0 10px #34d399}.eyebrow{color:#6ee7b7;font:10px/1.4 ui-monospace,monospace;letter-spacing:1.8px;text-transform:uppercase}h1{margin:6px 0 14px;font-size:30px;line-height:1.05;letter-spacing:-1px}.panel{padding:15px;border:1px solid rgba(255,255,255,.09);border-radius:15px;background:linear-gradient(145deg,rgba(20,24,27,.96),rgba(12,14,16,.96));box-shadow:0 12px 30px rgba(0,0,0,.24)}.row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.05);font-size:12px}.row:last-child{border-bottom:0}.row span{color:#89938e}.row b{color:#eef1f0;font-weight:800;text-align:right}.barRow{display:flex;justify-content:space-between;margin:14px 0 5px;font-size:11px;font-weight:800;color:#d1d8d4}.bar{height:7px;border-radius:20px;background:rgba(255,255,255,.08);overflow:hidden}.fill{height:100%;border-radius:20px;background:linear-gradient(90deg,#34d399,#6ee7b7);box-shadow:0 0 12px rgba(52,211,153,.5)}.footer{display:flex;align-items:center;justify-content:space-between;margin-top:20px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08);color:#7d8984;font-size:10px}.link{color:#34d399;text-decoration:none;font-weight:700}
</style></head><body><main class="screen"><div class="grid"></div><div class="content"><header class="top"><div class="brand"><span class="mark">◈</span><span>nexora</span></div><span class="live"><span class="dot"></span>OPERATIONAL</span></header><div class="eyebrow">Runtime · live from the host</div><h1>Everything<br>checks out.</h1><section class="panel">${rowHTML}</section><div class="barRow"><span>Memory pressure</span><b>${ramPercent}%</b></div><div class="bar"><div class="fill" style="width:${ramPercent}%"></div></div><footer class="footer"><span>Self-taught · still learning</span><a class="link" href="${PORTFOLIO_URL}" target="_blank" rel="noopener">Open full portfolio ↗</a></footer></div></main></body></html>`;
}

export default {
  name: 'alpha',
  aliases: ['alpha3d', 'portfolio3d'],
  category: 'general',
  description: 'Portfolio and live system status as one rich HTML sheet.',
  cooldown: 5000,
  execute: async ({ m, sock, db }) => {
    const latency = await measureLatency(sock);

    const totalRam = os.totalmem();
    const freeRam = os.freemem();
    const usedRam = totalRam - freeRam;

    const systemHTML = buildSystemHTML({
      uptime: formatUptime(process.uptime()),
      ramUsedMb: Math.round(usedRam / 1024 / 1024),
      ramTotalMb: Math.round(totalRam / 1024 / 1024),
      ramPercent: totalRam ? Math.round((usedRam / totalRam) * 100) : 0,
      latency,
      users: Object.keys(db?.data?.users || {}).length,
      chats: Object.keys(db?.data?.groups || {}).length,
      cpu: (os.cpus()[0]?.model || 'CPU').slice(0, 22),
      node: process.version,
    });

    const htmlTab = (id, header, payload) =>
      tab({
        id,
        header,
        sections: [section(primitives.html({ payload, url: PORTFOLIO_URL, trustedSources: TRUSTED_SOURCES }))],
      });

    const result = await sendGenAICard(sock, m.chat, {
      sections: [
        section(primitives.markdown('> ◈ moonson · portfolio & runtime')),
      ],
      screens: [
        buttonSheetScreen({
          title: '◈ nexora',
          tabs: [
            htmlTab('portfolio', 'Portfolio', buildProfileHTML()),
            htmlTab('projects', 'Projects', buildProjectsHTML()),
            htmlTab('system', 'System', systemHTML),
          ],
        }),
      ],
      fallbackText:
        `◈ moonson — Software Developer\n` +
        `Portfolio: ${PORTFOLIO_URL}\n` +
        `Uptime: ${formatUptime(process.uptime())} · Users: ${Object.keys(db?.data?.users || {}).length}`,
    });

    if (!result.ok) {
      console.warn('[alpha] card relay failed:', result.error);
    }
    return result;
  },
};
