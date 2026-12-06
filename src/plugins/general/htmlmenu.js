/**
 * htmlmenu.js — .htmlmenu — the command menu as an in-chat HTML card.
 *
 * Third caller of `sendHtmlCard()` and the multi-tab path of the transport:
 * one tab per view, each its own sandboxed document, so the tab strip is the
 * navigation and the card never grows a wall of text.
 *
 * Public on purpose — it is a menu. `.dashboardhtml` is the owner-only one.
 *
 * Usage: .htmlmenu
 */
import crypto from 'crypto';
import { client } from '../../core/client.js';
import { buildCategoryIndex, categoryEmoji, titleize } from '../../lib/commandDirectory.js';
import { sendHtmlCard } from '../../lib/htmlCard.js';
import brand from '../../../config/brand.js';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const SHELL = (title, body) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
  :root{--bg:#0b0d12;--panel:#12151d;--line:#222834;--ink:#e8ecf3;--dim:#8b95a7;--brand:#7dd3fc;--accent:#34d399}
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;background:var(--bg);color:var(--ink);
    font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
  .wrap{padding:14px 13px 18px}
  .head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:12px}
  .title{font-size:14px;font-weight:700;letter-spacing:.02em}
  .title span{color:var(--brand)}
  .count{font-size:10px;color:var(--dim);letter-spacing:.08em;text-transform:uppercase}
  .cards{display:grid;grid-template-columns:1fr 1fr;gap:9px}
  .card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 11px}
  .card .emo{font-size:15px;line-height:1}
  .card .name{font-size:12px;font-weight:600;margin-top:6px}
  .card .num{font-size:10px;color:var(--dim);margin-top:2px}
  .row{display:flex;align-items:center;gap:9px;background:var(--panel);border:1px solid var(--line);
    border-radius:10px;padding:9px 11px;margin-bottom:7px}
  .row .emo{font-size:14px}
  .row .body{min-width:0}
  .row .name{font-size:12px;font-weight:600}
  .row .desc{font-size:10px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .row .uses{margin-left:auto;font-size:10px;color:var(--accent);font-variant-numeric:tabular-nums}
  .hint{margin-top:10px;font-size:10px;color:var(--dim)}
  code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:var(--brand)}
</style>
</head>
<body><div class="wrap">${body}</div></body>
</html>`;

function categoriesTab(byCat, prefix) {
  const cards = [...byCat.entries()]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(
      ([cat, cmds]) => `
      <div class="card">
        <div class="emo">${esc(categoryEmoji(cat))}</div>
        <div class="name">${esc(titleize(cat))}</div>
        <div class="num">${cmds.length} command${cmds.length === 1 ? '' : 's'}</div>
      </div>`
    )
    .join('');

  return SHELL(
    `${brand.name} · categories`,
    `<div class="head">
      <div class="title">${esc(brand.name.split(' ')[0])} <span>${esc(brand.name.split(' ').slice(1).join(' '))}</span></div>
      <div class="count">${byCat.size} categories</div>
    </div>
    <div class="cards">${cards}</div>
    <div class="hint">Open a category with <code>${esc(prefix)}help &lt;category&gt;</code> · every command also answers <code>${esc(prefix)}help &lt;command&gt;</code></div>`
  );
}

function popularTab(prefix) {
  const pluginStats = client.getPluginStats ? client.getPluginStats() : {};
  const rows = Object.entries(pluginStats)
    .filter(([, s]) => (s?.executions || 0) > 0)
    .sort((a, b) => (b[1].executions || 0) - (a[1].executions || 0))
    .slice(0, 8);

  // A fresh deployment has no counters yet; fall back to a starter set so the
  // tab is never empty.
  const entries = rows.length
    ? rows.map(([name, s]) => ({ name, uses: s.executions, desc: client.commands.get(name)?.description || '' }))
    : [...client.commands.entries()]
        .filter(([, cmd]) => cmd.category && cmd.category !== 'owner')
        .slice(0, 8)
        .map(([name, cmd]) => ({ name, uses: null, desc: cmd.description || '' }));

  const list = entries
    .map(
      (e) => `
      <div class="row">
        <div class="emo">${esc(categoryEmoji(client.commands.get(e.name)?.category))}</div>
        <div class="body">
          <div class="name">${esc(prefix)}${esc(e.name)}</div>
          <div class="desc">${esc(String(e.desc).replace(/\s+/g, ' ').slice(0, 70))}</div>
        </div>
        ${e.uses === null ? '' : `<div class="uses">${esc(e.uses)}×</div>`}
      </div>`
    )
    .join('');

  return SHELL(
    `${brand.name} · ${rows.length ? 'most used' : 'starter set'}`,
    `<div class="head">
      <div class="title">${rows.length ? 'Most used' : 'Start here'}</div>
      <div class="count">${client.commands.size} commands</div>
    </div>
    ${list}
    <div class="hint">Full list: <code>${esc(prefix)}menu</code> · search: <code>${esc(prefix)}help &lt;word&gt;</code></div>`
  );
}

export default {
  name: 'htmlmenu',
  aliases: ['menuhtml', 'htmlhelp'],
  category: 'general',
  description: '🧩 The command menu as an in-chat HTML card (GenAIaeacdsnwHtmlPrimitive). Usage: .htmlmenu',
  cooldown: 6000,
  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';
    const byCat = buildCategoryIndex();

    if (!byCat.size) {
      return await m.reply.error('No commands are loaded — check the bot state with .menu.');
    }

    try {
      const result = await sendHtmlCard(sock, m.from, {
        tabs: [
          { id: 'tab_categories', header: 'Categories', html: categoriesTab(byCat, p) },
          { id: 'tab_popular', header: 'Commands', html: popularTab(p) },
        ],
        title: `${brand.name} · Menu`,
        fallbackText: [
          `🧩 *${brand.name} — menu*`,
          ``,
          ...[...byCat.entries()]
            .sort((a, b) => b[1].length - a[1].length)
            .slice(0, 8)
            .map(([cat, cmds]) => `${categoryEmoji(cat)} *${titleize(cat)}* — ${cmds.length}`),
          ``,
          `_${p}help <category> for the commands inside one._`,
        ].join('\n'),
        quoted: m,
        responseId: crypto.randomUUID(),
      });

      console.log(
        `[htmlmenu] ${result.plain ? 'plain fallback' : 'html tabs'} ${Math.round(result.bytes / 1024)} KB id=${result.responseId}`
      );
    } catch (err) {
      await m.reply.error(`Menu card failed: ${err.message}`);
    }
  },
};
