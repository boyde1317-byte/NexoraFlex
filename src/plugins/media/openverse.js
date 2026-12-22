import { mixedCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Search free openly-licensed images and audio on Openverse. Usage: .ov <query> | .ov audio <query>',
  usage: 'Usage: `{prefix}ov <query>` for images, `{prefix}ov audio <query>` for audio.\nExample: `{prefix}ov anime wallpaper`',
  title: 'OPENVERSE',
  noResults: 'No {kind} found on Openverse for: {query}',
  rateLimited: 'Openverse is rate-limiting us right now. Try again in a minute.',
  failed: 'Openverse search failed: {error}',
  imageCaption: '🖼️ *{title}*\n👤 {creator}\n📄 License: {license}\n🔗 {source}',
  audioCaption: '🎵 *{title}*\n👤 {creator}\n📄 License: {license}\n🔗 {source}',
  unknownCreator: 'Unknown creator',
  untitled: 'Untitled',
  more: '➡️ More results',
  footer: 'NEXORA • Openverse',
};

const API = 'https://api.openverse.org/v1';
let tokenCache = { value: null, expiresAt: 0 };

async function authHeaders() {
  const id = process.env.OPENVERSE_CLIENT_ID;
  const secret = process.env.OPENVERSE_CLIENT_SECRET;
  if (!id || !secret) return {};
  if (tokenCache.value && Date.now() < tokenCache.expiresAt) {
    return { Authorization: `Bearer ${tokenCache.value}` };
  }
  try {
    const res = await fetch(`${API}/auth_tokens/token/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: id,
        client_secret: secret,
      }),
    });
    if (!res.ok) return {};
    const data = await res.json();
    if (!data.access_token) return {};
    const ttlMs = Math.max(60, (data.expires_in || 36000) - 120) * 1000;
    tokenCache = { value: data.access_token, expiresAt: Date.now() + ttlMs };
    return { Authorization: `Bearer ${tokenCache.value}` };
  } catch (_) {
    return {};
  }
}

async function search(kind, query, index) {
  const pageSize = 20;
  const page = Math.floor(index / pageSize) + 1;
  const url = `${API}/${kind}/?q=${encodeURIComponent(query)}&page_size=${pageSize}&page=${page}`;
  const res = await fetch(url, { headers: await authHeaders() });
  if (res.status === 429) {
    const err = new Error('rate-limited');
    err.rateLimited = true;
    throw err;
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const results = Array.isArray(data.results) ? data.results : [];
  return { item: results[index % pageSize] || null, total: data.result_count || results.length };
}

function captionFor(template, item) {
  const license = [item.license, item.license_version].filter(Boolean).join(' ').toUpperCase() || 'See source';
  return fill(template, {
    title: item.title || TEXT.untitled,
    creator: item.creator || TEXT.unknownCreator,
    license,
    source: item.foreign_landing_url || item.url || '',
  });
}

export default {
  name: 'ov',
  aliases: ['openverse', 'ovimg'],
  category: 'media',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    let kind = 'images';
    let words = [...args];
    if ((words[0] || '').toLowerCase() === 'audio') {
      kind = 'audio';
      words = words.slice(1);
    }
    let index = 0;
    const last = words[words.length - 1] || '';
    const pageMatch = last.match(/^#(\d+)$/);
    if (pageMatch) {
      index = Math.max(0, parseInt(pageMatch[1], 10) - 1);
      words = words.slice(0, -1);
    }
    const query = words.join(' ').trim();
    if (!query) {
      return await m.reply.info(fill(TEXT.usage, { prefix: p }), TEXT.title);
    }

    try {
      const { item, total } = await search(kind, query, index);
      if (!item || !item.url) {
        return await m.reply.error(fill(TEXT.noResults, { kind, query }));
      }

      if (kind === 'audio') {
        await sock.sendMessage(m.from, {
          audio: { url: item.url },
          mimetype: item.filetype ? `audio/${item.filetype}` : 'audio/mpeg',
          ptt: false,
        }, { quoted: m });
        await m.reply(captionFor(TEXT.audioCaption, item));
      } else {
        await sock.sendMessage(m.from, {
          image: { url: item.url },
          caption: captionFor(TEXT.imageCaption, item),
        }, { quoted: m });
      }

      if (index + 1 < total) {
        try {
          const moreCmd = kind === 'audio'
            ? `${p}ov audio ${query} #${index + 2}`
            : `${p}ov ${query} #${index + 2}`;
          await mixedCard(sock, m.from, {
            text: `Result ${index + 1} of ${total} for *${query}*`,
            footer: TEXT.footer,
          }, [
            { kind: 'action', label: TEXT.more, cmd: moreCmd },
          ], { quoted: m });
        } catch (_) {}
      }
    } catch (err) {
      if (err.rateLimited) return await m.reply.error(TEXT.rateLimited);
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  },
};
