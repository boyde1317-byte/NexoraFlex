/**
 * animefind.js — .animefind — anime catalogue search, genres and detail.
 *
 * The command half of the ported Nekopoi scraper: `latest`, `search`,
 * `category` and `get` all live in src/lib/animeApi.js, now reading a
 * catalogue API instead of an adult mirror. Nothing here streams or
 * downloads anything, and adult entries are filtered in the client.
 *
 * Usage:
 *   .animefind <title>            search by title
 *   .animefind top                currently airing, most popular first
 *   .animefind genre <name>       popular entries in a genre
 *   .animefind info <id|url>      full detail for a MAL or AniList id/url
 */
import { latest, search, category, get } from '../../lib/animeApi.js';

const MAX_SYNOPSIS = 700;

function clean(text) {
  return String(text || '').replace(/\s+\n/g, '\n').trim();
}

function formatList(results, heading) {
  const lines = [`📺 *${heading}*`, ''];

  results.slice(0, 8).forEach((item, i) => {
    const bits = [
      item.date,
      item.episodes ? `${item.episodes} eps` : null,
      item.score ? `⭐ ${item.score}` : null,
    ].filter(Boolean).join(' • ');

    lines.push(`${i + 1}. *${item.title}*`);
    if (bits) lines.push(`   ${bits}`);
    if (item.url) lines.push(`   ${item.url}`);
  });

  lines.push('', '🔎 `.animefind info <id>` for the full record.');
  return lines.join('\n');
}

function formatDetail(result) {
  const facts = [
    result.score ? `⭐ ${result.score}` : null,
    result.format,
    result.episodes ? `${result.episodes} eps` : null,
    result.status,
    result.year ? `${result.year}${result.season ? ` ${result.season.toLowerCase()}` : ''}` : null,
  ].filter(Boolean).join(' • ');

  const lines = [`🎬 *${result.title}*`, ''];

  if (facts) lines.push(facts, '');
  if (result.studios?.length) lines.push(`🏢 ${result.studios.join(', ')}`);
  if (result.genres?.length) lines.push(`🏷️ ${result.genres.join(', ')}`);
  if (result.studios?.length || result.genres?.length) lines.push('');

  const synopsis = clean(result.description);
  lines.push(synopsis.length > MAX_SYNOPSIS ? `${synopsis.slice(0, MAX_SYNOPSIS).trim()}…` : synopsis);

  if (result.trailer) lines.push('', `▶️ ${result.trailer}`);
  if (result.url) lines.push(`🔗 ${result.url}`);

  return lines.join('\n');
}

export default {
  name: 'animefind',
  aliases: ['animesearch', 'animeinfo', 'mal'],
  category: 'anime',
  description: 'Anime catalogue: search, genres and full detail. Usage: .animefind <title> | .animefind top | .animefind genre <name> | .animefind info <id>',
  cooldown: 8000,
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const first = String(args[0] || '').toLowerCase();
    const rest = args.slice(1).join(' ').trim();

    const usage = [
      '📺 *ANIME FIND*',
      '',
      `• ${p}animefind <title> — search by title`,
      `• ${p}animefind top — airing now, most popular first`,
      `• ${p}animefind genre <name> — popular in a genre`,
      `• ${p}animefind info <id|url> — full record`,
    ].join('\n');

    if (!first) return m.reply(usage);

    // ── detail ────────────────────────────────────────────────────────────
    if (first === 'info') {
      if (!rest) return m.reply(`Give an id or a link, e.g. \`${p}animefind info 16498\``);

      const { status, result, message } = await get(rest);

      if (!status || !result) return m.reply.error(`Could not find that one: ${message}`);

      const caption = formatDetail(result);

      if (result.thumb) {
        return sock.sendMessage(m.from, { image: { url: result.thumb }, caption }, { quoted: m });
      }

      return m.reply(caption);
    }

    // ── airing now ────────────────────────────────────────────────────────
    if (first === 'top' || first === 'latest' || first === 'airing') {
      const { status, results, message } = await latest();

      if (!status) return m.reply.error(message);
      if (!results.length) return m.reply('Nothing airing came back.');

      return m.reply(formatList(results, 'AIRING NOW'));
    }

    // ── genre ─────────────────────────────────────────────────────────────
    if (first === 'genre') {
      if (!rest) return m.reply(`Which genre? e.g. \`${p}animefind genre sports\``);

      const { status, results, category: name, message } = await category(rest);

      if (!status) return m.reply.error(message);
      if (!results.length) return m.reply(`Nothing came back for "${rest}".`);

      return m.reply(formatList(results, `${String(name).toUpperCase()} PICKS`));
    }

    // ── title search ──────────────────────────────────────────────────────
    const query = args.join(' ').trim();
    const { status, results, message } = await search(query);

    if (!status) return m.reply.error(message);
    if (!results.length) return m.reply(`No anime matched "${query}".`);

    return m.reply(formatList(results, `RESULTS FOR "${query.toUpperCase()}"`));
  },
};
