import { scpStore } from '../../scp/store.js';
import { parseSCPPage, politeGet, syncSCP } from '../../scp/indexer.js';
import { chunkSCPText, formatSCPHeader } from '../../scp/message.js';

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

async function sendRandomPage({ m, sock, page }) {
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
      text: 'I could not attach an image scraped from this SCP article, so I did not send a text-only entry. Try `.scp sync` to refresh the local index, then try again.',
    }, { quoted: m });
  }

  const article = String(currentPage.content || currentPage.excerpt || '');
  const chunks = chunkSCPText(article);
  if (!chunks.length) {
    return sock.sendMessage(m.from, { text: 'The SCP image was attached, but no article text is available in the local index.' });
  }

  for (let index = 0; index < chunks.length; index += 1) {
    const part = chunks.length > 1 ? `*Full article · Part ${index + 1}/${chunks.length}*\n\n` : '*Full article*\n\n';
    await sock.sendMessage(m.from, { text: `${part}${chunks[index]}` });
  }
}

export default {
  name: 'scp',
  aliases: ['scpsearch', 'scpfoundation'],
  category: 'utility',
  description: 'Search and browse the SCP Foundation index.',
  permissions: undefined,
  cooldown: 3000,
  execute: async ({ m, sock, args, isOwner }) => {
    const sub = String(args?.[0] || 'help').toLowerCase();
    const rest = args?.slice(1).join(' ').trim();
    if (sub === 'help') {
      return sock.sendMessage(m.from, { text: '*THE SCP FOUNDATION*\n.scp search <query>\n.scp random [scp|tale]\n.scp tags\n.scp tag <tag>\n.scp favorite <id|url>\n.scp unfavorite <id|url>\n.scp favorites\n.scp sync (owner)' }, { quoted: m });
    }
    if (sub === 'search') {
      const results = scpStore.search(rest, 8);
      return sock.sendMessage(m.from, { text: results.length ? results.map((p, i) => pageLine(p, i + 1)).join('\n\n') : 'No indexed SCP pages matched that query. Try `.scp sync` first.' }, { quoted: m });
    }
    if (sub === 'random') {
      const page = scpStore.random(['scp', 'tale', 'goi-format'].includes(rest?.toLowerCase()) ? rest.toLowerCase() : null);
      if (!page) return sock.sendMessage(m.from, { text: 'The SCP index is empty. An owner should run `.scp sync`.' }, { quoted: m });
      return sendRandomPage({ m, sock, page });
    }
    if (sub === 'tags') {
      const tags = scpStore.tags(60);
      return sock.sendMessage(m.from, { text: tags.length ? tags.map(t => `#${t.tag} (${t.count})`).join('  ') : 'No tags are indexed yet.' }, { quoted: m });
    }
    if (sub === 'tag') {
      const results = scpStore.pagesByTag(rest, 10);
      return sock.sendMessage(m.from, { text: results.length ? results.map((p, i) => pageLine(p, i + 1)).join('\n\n') : `No pages found for #${rest}.` }, { quoted: m });
    }
    if (sub === 'favorite' || sub === 'unfavorite') {
      const page = /^https?:\/\//i.test(rest) ? scpStore.getByUrl(rest) : scpStore.getById(Number(rest));
      if (!page) return sock.sendMessage(m.from, { text: 'Give a valid indexed page id or URL.' }, { quoted: m });
      if (sub === 'favorite') scpStore.favorite(userId(m), page.id); else scpStore.unfavorite(userId(m), page.id);
      return sock.sendMessage(m.from, { text: `${sub === 'favorite' ? 'Added to' : 'Removed from'} your SCP favorites: ${page.title}` }, { quoted: m });
    }
    if (sub === 'favorites') {
      const results = scpStore.favorites(userId(m));
      return sock.sendMessage(m.from, { text: results.length ? results.map((p, i) => pageLine(p, i + 1)).join('\n\n') : 'You have no SCP favorites yet.' }, { quoted: m });
    }
    if (sub === 'sync') {
      if (!isOwner && !(await m.isOwner)) return sock.sendMessage(m.from, { text: 'Only the configured bot owner can run SCP synchronization.' }, { quoted: m });
      const result = await syncSCP({ limit: Number(process.env.SCP_PAGE_LIMIT || 100), includeNonScp: process.env.SCP_INCLUDE_NON_SCP === 'true' });
      return sock.sendMessage(m.from, { text: `SCP sync complete. Discovered ${result.discovered}, added ${result.added}, changed ${result.changed}, failed ${result.failed}. Total indexed: ${result.total}.` }, { quoted: m });
    }
    return sock.sendMessage(m.from, { text: 'Unknown SCP command. Use `.scp help`.' }, { quoted: m });
  },
};
