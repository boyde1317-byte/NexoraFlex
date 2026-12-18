import { scpStore } from '../../scp/store.js';
import { syncSCP } from '../../scp/indexer.js';

const userId = (m) => m.sender || m.participant || m.author || m.from;
const pageLine = (p, i = 0) => `${i ? `${i}. ` : ''}${p.title}${p.number ? ` (${p.number})` : ''}\n${p.url}${p.tags?.length ? `\n#${p.tags.slice(0, 6).join(' #')}` : ''}`;
const details = (p) => `*${p.title}*\n${p.url}\n\n${(p.excerpt || p.content || '').slice(0, 850)}${(p.content || '').length > 850 ? '…' : ''}\n\nRating: ${p.rating ?? 'unknown'} | Tags: ${p.tags?.slice(0, 8).join(', ') || 'none'}`;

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
      return sock.sendMessage(m.from, { text: page ? details(page) : 'The SCP index is empty. An owner should run `.scp sync`.' }, { quoted: m });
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
