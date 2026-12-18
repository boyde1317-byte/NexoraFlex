import { client } from '../../core/client.js';
import brand from '../../../config/brand.js';
import { buildCategoryIndex, categoryEmoji, titleize } from '../../lib/commandDirectory.js';
import { sendHtmlCard, htmlShell } from '../../lib/htmlCard.js';
import { formatUptime } from '../../lib/utils.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: '🧩 The command index as a full-height HTML sheet (categories, usage, build).',
  indexEyebrow: 'Command index · live registry',
  indexTitle: 'Everything<br>you can run.',
  indexLead: '<em>{total}</em> commands across <em>{categories}</em> categories, straight from the running registry — not a hardcoded list. Tap a tab for what people actually use.',
  liveCount: '{total} LIVE',
  footerPrefix: 'prefix {prefix} · {total} commands',
  footerBrand: '{botName} v{version}',
  usageEyebrow: 'Usage · since this boot',
  noRunsTitle: 'No runs<br>yet.',
  noRunsLead: 'Nothing has been executed on this instance so far. The index tab still has every command that is loaded.',
  idle: 'IDLE',
  footerPrefixOnly: 'prefix {prefix}',
  usageTitle: 'What people<br>actually run.',
  usageLead: 'Measured on this instance only, so a fresh deploy starts empty. <em>{count}</em> command{plural} have been used at least once.',
  liveTop: '{runs} TOP',
  footerLoaded: '{total} commands loaded',
  buildEyebrow: 'Build · this instance',
  buildTitle: 'One registry,<br>no stale list.',
  buildLead: 'The menu reads the same registry the dispatcher resolves against, so a command that is loaded is a command that runs.',
  healthy: 'HEALTHY',
  openIndex: 'Open the index',
  noCommands: 'No commands are loaded — check the bot state with {prefix}menu.',
  lead: '> ◈ {botName} · {total} commands · prefix {prefix}',
  cardTitle: 'Command index',
  screenTitle: '{botName} · index',
  fallback: '🧩 *{botName} — menu*\n\n{categories}\n\n{total} commands · prefix {prefix} · v{version}',
  fallbackRow: '{emoji} *{category}* — {count}',
  buildAction: 'Building the menu card',
  tabs: { categories: 'Categories', usage: 'Most used', build: 'Build' },
};

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function readRegistry() {
  const byCat = buildCategoryIndex();
  const cats = [];
  let total = 0;

  for (const [cat, list] of byCat) {
    if (cat === 'owner') continue;
    const visible = list.filter((c) => !c.ownerOnly);
    if (!visible.length) continue;
    cats.push({ cat, list: visible });
    total += visible.length;
  }

  cats.sort((a, b) => b.list.length - a.list.length);

  const stats = client.getPluginStats?.() || {};
  const used = Object.entries(stats)
    .map(([name, s]) => ({ name, runs: s?.executions || 0, errors: s?.errors || 0 }))
    .filter((c) => c.runs > 0)
    .sort((a, b) => b.runs - a.runs)
    .slice(0, 8);

  return { cats, total, used, aliases: client.aliases?.size || 0 };
}

function categoriesHTML({ cats, total }, prefix) {
  const widest = cats[0]?.list.length || 1;

  const rows = cats
    .map(({ cat, list }) => {
      const preview = list.slice(0, 3).map((c) => c.name).join(' · ');
      const more = list.length > 3 ? ` +${list.length - 3}` : '';
      return `<div class="cat"><span class="ico">${categoryEmoji(cat)}</span><div class="meta"><div class="name">${esc(titleize(cat))}</div><div class="sub">${esc(prefix)}${esc(preview)}${esc(more)}</div></div><span class="n">${list.length}</span></div>`;
    })
    .join('');

  return htmlShell({
    eyebrow: TEXT.indexEyebrow,
    title: TEXT.indexTitle,
    lead: fill(TEXT.indexLead, { total, categories: cats.length }),
    live: fill(TEXT.liveCount, { total }),
    body: `<section class="panel"><h2>Categories</h2>${rows}</section>
      <div class="barRow"><span>Largest category</span><b>${esc(titleize(cats[0]?.cat || '—'))}</b></div>
      <div class="bar"><div class="fill" style="width:${Math.round(((cats[0]?.list.length || 0) / widest) * 100)}%"></div></div>`,
    footerLeft: fill(TEXT.footerPrefix, { prefix: esc(prefix), total }),
    footerRight: fill(TEXT.footerBrand, { botName: brand.name, version: brand.version }),
    minHeight: 680,
  });
}

function mostUsedHTML({ used, total }, prefix) {
  if (!used.length) {
    return htmlShell({
      eyebrow: TEXT.usageEyebrow,
      title: TEXT.noRunsTitle,
      lead: TEXT.noRunsLead,
      live: TEXT.idle,
      liveTone: 'warn',
      body: `<section class="panel"><div class="row"><span>Commands available</span><b>${total}</b></div><div class="row"><span>Executions recorded</span><b>0</b></div></section>`,
      footerLeft: fill(TEXT.footerPrefixOnly, { prefix: esc(prefix) }),
      footerRight: fill(TEXT.footerBrand, { botName: brand.name, version: brand.version }),
      minHeight: 680,
    });
  }

  const top = used[0].runs || 1;
  const rows = used
    .map(
      (c) =>
        `<div class="cat"><span class="ico">▸</span><div class="meta"><div class="name">${esc(prefix)}${esc(c.name)}</div><div class="sub">${c.errors ? `${c.errors} error${c.errors === 1 ? '' : 's'}` : 'no errors'}</div></div><span class="n">${c.runs}</span></div>`
    )
    .join('');

  return htmlShell({
    eyebrow: TEXT.usageEyebrow,
    title: TEXT.usageTitle,
    lead: fill(TEXT.usageLead, { count: used.length, plural: used.length === 1 ? '' : 's' }),
    live: fill(TEXT.liveTop, { runs: used[0].runs }),
    body: `<section class="panel"><h2>Most executed</h2>${rows}</section>
      <div class="barRow"><span>${esc(prefix)}${esc(used[0].name)} vs the rest</span><b>${used[0].runs}</b></div>
      <div class="bar"><div class="fill" style="width:${Math.round((used[0].runs / top) * 100)}%"></div></div>`,
    footerLeft: fill(TEXT.footerLoaded, { total }),
    footerRight: fill(TEXT.footerBrand, { botName: brand.name, version: brand.version }),
    minHeight: 680,
  });
}

function aboutHTML({ total, aliases }, prefix) {
  return htmlShell({
    eyebrow: TEXT.buildEyebrow,
    title: TEXT.buildTitle,
    lead: TEXT.buildLead,
    live: TEXT.healthy,
    body: `<section class="panel"><h2>Runtime</h2>
        <div class="row"><span>Brand</span><b>${esc(brand.name)}</b></div>
        <div class="row"><span>Version</span><b>v${esc(brand.version)}</b></div>
        <div class="row"><span>Commands</span><b>${total}</b></div>
        <div class="row"><span>Aliases</span><b>${aliases}</b></div>
        <div class="row"><span>Uptime</span><b>${esc(formatUptime(process.uptime()))}</b></div>
        <div class="row"><span>Node</span><b>${esc(process.version)}</b></div>
      </section>
      <div class="chips"><span class="chip"><b>${esc(prefix)}</b> prefix</span><span class="chip">HTML card</span><span class="chip">GenAIaeacdsnwHtmlPrimitive</span></div>`,
    footerLeft: esc(brand.signature || brand.creator || ''),
    footerRight: TEXT.openIndex,
    footerHref: brand.contact?.link || '',
    minHeight: 680,
  });
}

export default {
  name: 'htmlmenu',
  aliases: ['menuhtml', 'htmlhelp', 'hmenu'],
  category: 'general',
  description: TEXT.description,
  cooldown: 6000,
  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';

    try {
      const registry = readRegistry();
      if (!registry.total) {
        return await m.reply.error(fill(TEXT.noCommands, { prefix: p }));
      }

      const result = await sendHtmlCard(sock, m.from, {
        lead: fill(TEXT.lead, { botName: brand.name, total: registry.total, prefix: p }),
        title: TEXT.cardTitle,
        screenTitle: fill(TEXT.screenTitle, { botName: brand.name }),
        tabs: [
          { id: 'categories', header: TEXT.tabs.categories, html: categoriesHTML(registry, p) },
          { id: 'usage', header: TEXT.tabs.usage, html: mostUsedHTML(registry, p) },
          { id: 'about', header: TEXT.tabs.build, html: aboutHTML(registry, p) },
        ],
        fallbackText: fill(TEXT.fallback, {
          botName: brand.name,
          categories: registry.cats.slice(0, 10)
            .map(({ cat, list }) => fill(TEXT.fallbackRow, { emoji: categoryEmoji(cat), category: titleize(cat), count: list.length }))
            .join('\n'),
          total: registry.total, prefix: p, version: brand.version,
        }),
      });

      if (!result.ok) {
        console.warn('[htmlmenu] card relay failed, text fallback sent:', result.error);
      }
      return result;
    } catch (err) {
      console.error('[htmlmenu]', err.message);
      return await m.reply.error(fill(strings.common.failedAction, { action: TEXT.buildAction, error: err.message }));
    }
  },
};
