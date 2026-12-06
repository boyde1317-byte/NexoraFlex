/**
 * htmlmenu.js — .htmlmenu — the command index as an ALPHA-style HTML sheet.
 *
 * Same chrome as .alpha (src/lib/htmlCard.js → htmlShell): a full-height
 * #08090b screen with the emerald/amber wash, the 36px grid mask and the
 * oversized headline, so the card fills the sheet instead of sitting in it as
 * a small box. Three tabs ride a button sheet: the category index, what people
 * actually run, and the build itself.
 *
 * Public on purpose — a menu is for everyone. Owner-only commands are filtered
 * out of the index, so the card never advertises a command that will refuse
 * the reader.
 *
 * Usage: .htmlmenu            → the card
 *        .htmlmenu <category> → jump straight to one category's commands
 */
import { client } from '../../core/client.js';
import brand from '../../../config/brand.js';
import { buildCategoryIndex, categoryEmoji, titleize } from '../../lib/commandDirectory.js';
import { sendHtmlCard, htmlShell } from '../../lib/htmlCard.js';
import { formatUptime } from '../../lib/utils.js';

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Everything a card needs, read once so the tabs cannot disagree. */
function readRegistry() {
  const byCat = buildCategoryIndex();
  const cats = [];
  let total = 0;

  for (const [cat, list] of byCat) {
    if (cat === 'owner') continue; // owner commands are not for the reader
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
    eyebrow: 'Command index · live registry',
    title: 'Everything<br>you can run.',
    lead: `<em>${total}</em> commands across <em>${cats.length}</em> categories, straight from the running registry — not a hardcoded list. Tap a tab for what people actually use.`,
    live: `${total} LIVE`,
    body: `<section class="panel"><h2>Categories</h2>${rows}</section>
      <div class="barRow"><span>Largest category</span><b>${esc(titleize(cats[0]?.cat || '—'))}</b></div>
      <div class="bar"><div class="fill" style="width:${Math.round(((cats[0]?.list.length || 0) / widest) * 100)}%"></div></div>`,
    footerLeft: `prefix ${esc(prefix)} · ${total} commands`,
    footerRight: `${brand.name} v${brand.version}`,
    minHeight: 680,
  });
}

function mostUsedHTML({ used, total }, prefix) {
  if (!used.length) {
    return htmlShell({
      eyebrow: 'Usage · since this boot',
      title: 'No runs<br>yet.',
      lead: 'Nothing has been executed on this instance so far. The index tab still has every command that is loaded.',
      live: 'IDLE',
      liveTone: 'warn',
      body: `<section class="panel"><div class="row"><span>Commands available</span><b>${total}</b></div><div class="row"><span>Executions recorded</span><b>0</b></div></section>`,
      footerLeft: `prefix ${esc(prefix)}`,
      footerRight: `${brand.name} v${brand.version}`,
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
    eyebrow: 'Usage · since this boot',
    title: 'What people<br>actually run.',
    lead: `Measured on this instance only, so a fresh deploy starts empty. <em>${used.length}</em> command${used.length === 1 ? '' : 's'} have been used at least once.`,
    live: `${used[0].runs} TOP`,
    body: `<section class="panel"><h2>Most executed</h2>${rows}</section>
      <div class="barRow"><span>${esc(prefix)}${esc(used[0].name)} vs the rest</span><b>${used[0].runs}</b></div>
      <div class="bar"><div class="fill" style="width:${Math.round((used[0].runs / top) * 100)}%"></div></div>`,
    footerLeft: `${total} commands loaded`,
    footerRight: `${brand.name} v${brand.version}`,
    minHeight: 680,
  });
}

function aboutHTML({ total, aliases }, prefix) {
  return htmlShell({
    eyebrow: 'Build · this instance',
    title: 'One registry,<br>no stale list.',
    lead: 'The menu reads the same registry the dispatcher resolves against, so a command that is loaded is a command that runs.',
    live: 'HEALTHY',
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
    footerRight: 'Open the index',
    footerHref: brand.contact?.link || '',
    minHeight: 680,
  });
}

export default {
  name: 'htmlmenu',
  aliases: ['menuhtml', 'htmlhelp', 'hmenu'],
  category: 'general',
  description: '🧩 The command index as a full-height HTML sheet (categories, usage, build).',
  cooldown: 6000,
  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';

    try {
      const registry = readRegistry();
      if (!registry.total) {
        return await m.reply.error('No commands are loaded — check the bot state with .menu.');
      }

      const result = await sendHtmlCard(sock, m.from, {
        // Same shape .alpha relays: one markdown strip, then the button sheet.
        lead: `> ◈ ${brand.name} · ${registry.total} commands · prefix ${p}`,
        title: 'Command index',
        screenTitle: `${brand.name} · index`,
        tabs: [
          { id: 'categories', header: 'Categories', html: categoriesHTML(registry, p) },
          { id: 'usage', header: 'Most used', html: mostUsedHTML(registry, p) },
          { id: 'about', header: 'Build', html: aboutHTML(registry, p) },
        ],
        fallbackText: [
          `🧩 *${brand.name} — menu*`,
          '',
          ...registry.cats.slice(0, 10).map(({ cat, list }) => `${categoryEmoji(cat)} *${titleize(cat)}* — ${list.length}`),
          '',
          `${registry.total} commands · prefix ${p} · v${brand.version}`,
        ].join('\n'),
      });

      if (!result.ok) {
        console.warn('[htmlmenu] card relay failed, text fallback sent:', result.error);
      }
      return result;
    } catch (err) {
      console.error('[htmlmenu]', err.message);
      return await m.reply.error(`Could not build the menu card: ${err.message}`);
    }
  },
};
