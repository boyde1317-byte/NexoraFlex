import { jaky } from '../../lib/webApis.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Browse & render ephoto360 text/photo effects.',
  couldNotFetchThe: 'Could not fetch the ephoto360 category list.',
  ephoto360CategoriesEphotoCategory: '*EPHOTO360 CATEGORIES*\n\n{lines}\n\n`{prefix}ephoto <category>` — list effects\n`{prefix}ephoto <category> <index> <text>` — render',
  ephoto360Title: 'EPHOTO360',
  notFound: 'Category not found. `{prefix}ephoto` shows all categories.',
  noEffectsFoundUnder: 'No effects found under *{catName}*.',
  andMoreRenderAny: '\n… and {style} more — render any by id: `{prefix}ephoto {slug} id:<effect-id> <text>`',
  effectsEphotoIndexText: '*{catName}* — {total} effects\n\n{lines}{more}\n\n`{prefix}ephoto {slug} <index> <text>` — render',
  notFound2: 'Effect not found in *{catName}*. `{prefix}ephoto {slug}` lists valid indexes.',
  usage: 'Usage: `{prefix}ephoto {slug} <index> <text>`',
  failed: 'The effect render failed.',
  renderSucceededButThe: 'Render succeeded but the download failed — try again.',
  styleTitleResult: '✨ *{styleTitle}*\n_{catName}_',
};

const CACHE = new Map(); // path -> { data, ts }
const CACHE_TTL = 10 * 60 * 1000; // category/effect lists are static — 10 min
const PAGE = 15;

async function cachedGet(path) {
  const hit = CACHE.get(path);
  if (hit && Date.now() - hit.ts < CACHE_TTL) return hit.data;
  const { ok, data } = await jaky.get(path);
  if (ok) CACHE.set(path, { data, ts: Date.now() });
  return ok ? data : null;
}

function findCategory(categories, needle) {
  const q = needle.toLowerCase().replace(/[\s_]+/g, '-');
  return categories.find((c) => c.slug === q)
    || categories.find((c) => c.slug.includes(q))
    || categories.find((c) => c.name.toLowerCase().replace(/[\s_]+/g, '-').includes(q))
    || null;
}

export default {
  name: 'ephoto360',
  aliases: ['ephoto'],
  category: 'media',
  description: TEXT.description,
  cooldown: 15000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';

    if (!jaky.hasKey()) {
      return await m.reply.error(strings.common.notConfigured);
    }

    
    if (!args.length) {
      const list = await cachedGet('/v1/ephoto360');
      if (!list?.categories?.length) return await m.reply.error(TEXT.couldNotFetchThe);
      const lines = list.categories.map((c, i) => `${String(i + 1).padStart(2, ' ')}. ${c.name}`);
      return await m.reply.info(
        fill(TEXT.ephoto360CategoriesEphotoCategory, { lines: lines.join('\n'), prefix: p }),
        TEXT.ephoto360Title
      );
    }

    // resolve the category from arg 0 (accepts slug, name, or list number)
    const list = await cachedGet('/v1/ephoto360');
    if (!list?.categories) return await m.reply.error(TEXT.couldNotFetchThe);
    const catArg = args[0];
    let cat = findCategory(list.categories, catArg);
    if (!cat && /^\d+$/.test(catArg)) {
      const idx = parseInt(catArg, 10) - 1;
      cat = list.categories[idx] || null;
    }
    if (!cat) return await m.reply.error(fill(TEXT.notFound, { prefix: p }));

    // fetch the effect list for the category
    const styles = await cachedGet(`/v1/ephoto360/${cat.slug}`);
    if (!styles?.styles?.length) return await m.reply.error(fill(TEXT.noEffectsFoundUnder, { catName: cat.name }));

    
    if (args.length === 1) {
      const page = Math.min(PAGE, styles.styles.length);
      const lines = styles.styles.slice(0, page).map((s, i) => `${String(i + 1).padStart(2, ' ')}. ${s.title}`);
      const more = styles.styles.length > page ? fill(TEXT.andMoreRenderAny, { style: styles.styles.length - page, prefix: p, slug: cat.slug }) : '';
      return await m.reply.info(
        fill(TEXT.effectsEphotoIndexText, { catName: cat.name.toUpperCase(), total: styles.total, lines: lines.join('\n'), more: more, prefix: p, slug: cat.slug }),
        TEXT.ephoto360Title
      );
    }

    
    // arg 1: index, `id:<n>`, or a bare effect id
    const ref = args[1];
    let style = null;
    if (/^id:?\d+$/.test(ref)) {
      const id = ref.replace(/^id:?/, '');
      style = styles.styles.find((s) => String(s.id) === id) || null;
    } else if (/^\d+$/.test(ref)) {
      style = styles.styles[parseInt(ref, 10) - 1] || null;
    } else {
      style = styles.styles.find((s) => s.id === ref || s.slug === ref) || null;
    }
    if (!style) return await m.reply.error(fill(TEXT.notFound2, { catName: cat.name, prefix: p, slug: cat.slug }));

    const text = args.slice(2).join(' ').trim();
    if (!text) return await m.reply.error(fill(TEXT.usage, { prefix: p, slug: cat.slug }));

    // optional photo fill — reply to a photo
    let imageUrl = null;
    try {
      const hasPhoto = m.hasMedia || (m.quoted?.message && Object.keys(m.quoted.message)[0]?.includes('Image'));
      if (hasPhoto) {
        const buffer = await (m.hasMedia ? m.download() : m.quoted.download());
        if (buffer) {
          const up = await jaky.uploadMedia(buffer, 'photo.jpg');
          if (up.ok) imageUrl = up.url;
        }
      }
    } catch (_) { /* photo fill is best-effort — text-only render still works */ }

    await m.react('⏳');
    const payload = { id: String(style.id), text };
    // schema accepts either spelling depending on effect type — send both
    if (imageUrl) {
      payload.imageUrl = imageUrl;
      payload.image_url = imageUrl;
    }
    const res = await jaky.post(`/v1/ephoto360/${cat.slug}`, payload, 240000);

    const url = res.data?.url || res.data?.result?.url || res.data?.data?.url;
    if (!res.ok || !url) {
      return await m.reply.error(res.data?.msg || TEXT.failed);
    }

    const buffer = await jaky.download(url);
    if (!buffer) return await m.reply.error(TEXT.renderSucceededButThe);

    return await sock.sendMessage(m.from, {
      image: buffer,
      caption: fill(TEXT.styleTitleResult, { styleTitle: style.title, catName: cat.name }),
    }, { quoted: m });
  },
};
