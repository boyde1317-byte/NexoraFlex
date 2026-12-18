/**
 * animefind.js — .animefind — anime catalogue search, genres and detail.
 *
 * The command half of the ported Nekopoi scraper: `latest`, `search`,
 */
import { latest, search, category, get } from '../../lib/animeApi.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Anime catalogue: search, genres and full detail. Usage: .animefind <title> | .animefind top | .animefind genre <name> | .animefind info <id>",
  giveIdLinkE: "Give an id or a link, e.g. `{prefix}animefind info 16498`",
  couldNotFindOne: "Could not find that one: {message}",
  nothingAiringCameBack: "Nothing airing came back.",
  whichGenreEG: "Which genre? e.g. `{prefix}animefind genre sports`",
  nothingCameBackRest: "Nothing came back for \"{rest}\".",
  noAnimeMatchedQuery: "No anime matched \"{query}\".",
  labelHeading: "📺 *{heading}*",
  airingNow: "AIRING NOW",
  namePicks: "{name} PICKS",
  resultsForQuery: "RESULTS FOR \"{query}\"",
  labelTitle: "🎬 *{title}*",
  labelAnimeFind: "📺 *ANIME FIND*",
  labelPrefixAnimefindTitleSearch: "• {prefix}animefind <title> — search by title",
  labelPrefixAnimefindTopAiring: "• {prefix}animefind top — airing now, most popular first",
  labelPrefixAnimefindGenreName: "• {prefix}animefind genre <name> — popular in a genre",
  labelPrefixAnimefindInfoId: "• {prefix}animefind info <id|url> — full record",
  animefindInfoIdFull: "🔎 `.animefind info <id>` for the full record.",
};

const MAX_SYNOPSIS = 700;

function clean(text) {
  return String(text || '').replace(/\s+\n/g, '\n').trim();
}

function formatList(results, heading) {
  const lines = [fill(TEXT.labelHeading, { heading }), ''];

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

  lines.push('', TEXT.animefindInfoIdFull);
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

  const lines = [fill(TEXT.labelTitle, { title: (result.title) }), ''];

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
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const first = String(args[0] || '').toLowerCase();
    const rest = args.slice(1).join(' ').trim();

    const usage = [
      TEXT.labelAnimeFind,
      '',
      fill(TEXT.labelPrefixAnimefindTitleSearch, { prefix: (p) }),
      fill(TEXT.labelPrefixAnimefindTopAiring, { prefix: (p) }),
      fill(TEXT.labelPrefixAnimefindGenreName, { prefix: (p) }),
      fill(TEXT.labelPrefixAnimefindInfoId, { prefix: (p) }),
    ].join('\n');

    if (!first) return m.reply(usage);

    if (first === 'info') {
      if (!rest) return m.reply(fill(TEXT.giveIdLinkE, { prefix: (p) }));

      const { status, result, message } = await get(rest);

      if (!status || !result) return m.reply.error(fill(TEXT.couldNotFindOne, { message }));

      const caption = formatDetail(result);

      if (result.thumb) {
        return sock.sendMessage(m.from, { image: { url: result.thumb }, caption }, { quoted: m });
      }

      return m.reply(caption);
    }

    if (first === 'top' || first === 'latest' || first === 'airing') {
      const { status, results, message } = await latest();

      if (!status) return m.reply.error(message);
      if (!results.length) return m.reply(TEXT.nothingAiringCameBack);

      return m.reply(formatList(results, TEXT.airingNow));
    }

    if (first === 'genre') {
      if (!rest) return m.reply(fill(TEXT.whichGenreEG, { prefix: (p) }));

      const { status, results, category: name, message } = await category(rest);

      if (!status) return m.reply.error(message);
      if (!results.length) return m.reply(fill(TEXT.nothingCameBackRest, { rest }));

      return m.reply(formatList(results, fill(TEXT.namePicks, { name: (String(name).toUpperCase()) })));
    }

    const query = args.join(' ').trim();
    const { status, results, message } = await search(query);

    if (!status) return m.reply.error(message);
    if (!results.length) return m.reply(fill(TEXT.noAnimeMatchedQuery, { query }));

    return m.reply(formatList(results, fill(TEXT.resultsForQuery, { query: (query.toUpperCase()) })));
  },
};
