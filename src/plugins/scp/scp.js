import { scpStore } from '../../scp/store.js';
import { parseSCPPage, politeGet, syncSCP } from '../../scp/indexer.js';
import { chunkSCPText, formatSCPHeader } from '../../scp/message.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Search and browse the SCP Foundation index.",
  iCouldNotAttach: "I could not attach an image scraped from this SCP article, so I did not send a text-only entry. Try `{prefix}scp sync` to refresh the local index, then try again.",
  theScpImageWas: "The SCP image was attached, but no article text is available in the local index.",
  theScpFoundationScp: "*THE SCP FOUNDATION*\n{prefix}scp search <query>\n{prefix}scp random [scp|tale]\n{prefix}scp tags\n{prefix}scp tag <tag>\n{prefix}scp favorite <id|url>\n{prefix}scp unfavorite <id|url>\n{prefix}scp favorites\n{prefix}scp sync (owner)",
  noIndexedScpPages: "No indexed SCP pages matched that query. Try `{prefix}scp sync` first.",
  theScpIndexEmpty: "The SCP index is empty. An owner should run `{prefix}scp sync`.",
  noTagsIndexedYet: "No tags are indexed yet.",
  noPagesFoundRest: "No pages found for #{rest}.",
  giveValidIndexedPage: "Give a valid indexed page id or URL.",
  valueScpFavoritesTitle: "{value} your SCP favorites: {title}",
  youHaveNoScp: "You have no SCP favorites yet.",
  onlyConfiguredBotOwner: "Only the configured bot owner can run SCP synchronization.",
  scpSyncCompleteDiscovered: "SCP sync complete. Discovered {discovered}, added {added}, changed {changed}, failed {failed}. Total indexed: {total}.",
  unknownScpCommandUse: "Unknown SCP command. Use `{prefix}scp help`.",
  fullArticle: "*Full article*\n\n",
  fullArticlePart: "*Full article · Part {part}/{total}*\n\n",
};

const userId = (m) => m.sender || m.participant || m.author || m.from;
const pageLine = (p, i = 0) => `${i ? `${i}. ` : ''}${p.title}${p.number ? ` (${p.number})` : ''}\n${p.url}${p.tags?.length ? `\n#${p.tags.slice(0, 6).join(' #')}` : ''}`;

async function refreshPageFromSource(page) {
  const parsed = parseSCPPage(await politeGet(page.url), page.url);
  scpStore.upsertPage(parsed);
  return scpStore.getByUrl(page.url) || {
    ...page,
    image_url: parsed.imageUrl,
    image_caption: parsed.imageCaption,
    content: parsed.content || page.content,
    tags: parsed.tags?.length ? parsed.tags : page.tags,
  };
}

async function sendRandomPage({ m, sock, page, prefix }) {
  let currentPage = page;
  if (!(currentPage.image_url || currentPage.imageUrl)) {
    try {
      currentPage = await refreshPageFromSource(currentPage);
    } catch (error) {
      console.warn('[SCP] source refresh for missing image failed:', error?.message || error);
    }
  }

  let imageSent = false;
  for (let attempt = 0; attempt < 2 && !imageSent; attempt += 1) {
    const imageUrl = currentPage.image_url || currentPage.imageUrl;
    if (!imageUrl) break;
    try {
      await sock.sendMessage(m.from, {
        image: { url: imageUrl },
        caption: formatSCPHeader(currentPage),
      }, { quoted: m });
      imageSent = true;
    } catch (error) {
      console.warn('[SCP] image delivery failed:', error?.message || error);
      if (attempt === 0) {
        try {
          currentPage = await refreshPageFromSource(currentPage);
        } catch (refreshError) {
          console.warn('[SCP] image refresh failed:', refreshError?.message || refreshError);
        }
      }
    }
  }

  if (!imageSent) {
    return sock.sendMessage(m.from, {
      text: fill(TEXT.iCouldNotAttach, { prefix }),
    }, { quoted: m });
  }

  const article = String(currentPage.content || currentPage.excerpt || '');
  const chunks = chunkSCPText(article);
  if (!chunks.length) {
    return sock.sendMessage(m.from, { text: TEXT.theScpImageWas });
  }

  for (let index = 0; index < chunks.length; index += 1) {
    const part = chunks.length > 1 ? fill(TEXT.fullArticlePart, { part: (index + 1), total: (chunks.length) }) : TEXT.fullArticle;
    await sock.sendMessage(m.from, { text: `${part}${chunks[index]}` });
  }
}

export default {
  name: 'scp',
  aliases: ['scpsearch', 'scpfoundation'],
  category: 'utility',
  description: TEXT.description,
  permissions: undefined,
  cooldown: 3000,
  execute: async ({ m, sock, args, isOwner, prefix }) => {
    const p = prefix || '.';
    const sub = String(args?.[0] || 'help').toLowerCase();
    const rest = args?.slice(1).join(' ').trim();
    if (sub === 'help') {
      return sock.sendMessage(m.from, { text: fill(TEXT.theScpFoundationScp, { prefix: (p) }) }, { quoted: m });
    }
    if (sub === 'search') {
      const results = scpStore.search(rest, 8);
      return sock.sendMessage(m.from, { text: results.length ? results.map((p, i) => pageLine(p, i + 1)).join('\n\n') : fill(TEXT.noIndexedScpPages, { prefix: (p) }) }, { quoted: m });
    }
    if (sub === 'random') {
      const page = scpStore.random(['scp', 'tale', 'goi-format'].includes(rest?.toLowerCase()) ? rest.toLowerCase() : null);
      if (!page) return sock.sendMessage(m.from, { text: fill(TEXT.theScpIndexEmpty, { prefix: (p) }) }, { quoted: m });
      return sendRandomPage({ m, sock, page, prefix: p });
    }
    if (sub === 'tags') {
      const tags = scpStore.tags(60);
      return sock.sendMessage(m.from, { text: tags.length ? tags.map(t => `#${t.tag} (${t.count})`).join('  ') : TEXT.noTagsIndexedYet }, { quoted: m });
    }
    if (sub === 'tag') {
      const results = scpStore.pagesByTag(rest, 10);
      return sock.sendMessage(m.from, { text: results.length ? results.map((p, i) => pageLine(p, i + 1)).join('\n\n') : fill(TEXT.noPagesFoundRest, { rest }) }, { quoted: m });
    }
    if (sub === 'favorite' || sub === 'unfavorite') {
      const page = /^https?:\/\//i.test(rest) ? scpStore.getByUrl(rest) : scpStore.getById(Number(rest));
      if (!page) return sock.sendMessage(m.from, { text: TEXT.giveValidIndexedPage }, { quoted: m });
      if (sub === 'favorite') scpStore.favorite(userId(m), page.id); else scpStore.unfavorite(userId(m), page.id);
      return sock.sendMessage(m.from, { text: fill(TEXT.valueScpFavoritesTitle, { value: (sub === 'favorite' ? 'Added to' : 'Removed from'), title: (page.title) }) }, { quoted: m });
    }
    if (sub === 'favorites') {
      const results = scpStore.favorites(userId(m));
      return sock.sendMessage(m.from, { text: results.length ? results.map((p, i) => pageLine(p, i + 1)).join('\n\n') : TEXT.youHaveNoScp }, { quoted: m });
    }
    if (sub === 'sync') {
      if (!isOwner && !(await m.isOwner)) return sock.sendMessage(m.from, { text: TEXT.onlyConfiguredBotOwner }, { quoted: m });
      const result = await syncSCP({ limit: Number(process.env.SCP_PAGE_LIMIT || 100), includeNonScp: process.env.SCP_INCLUDE_NON_SCP === 'true' });
      return sock.sendMessage(m.from, { text: fill(TEXT.scpSyncCompleteDiscovered, { discovered: (result.discovered), added: (result.added), changed: (result.changed), failed: (result.failed), total: (result.total) }) }, { quoted: m });
    }
    return sock.sendMessage(m.from, { text: fill(TEXT.unknownScpCommandUse, { prefix: (p) }) }, { quoted: m });
  },
};
