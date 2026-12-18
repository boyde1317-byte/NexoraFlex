import { selectMenu, richTableCard, mixedCard } from '../../lib/interactiveKit.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'TV series info — poster, info table, episodes.',
  tvSeries: 'TV Series',
  tv: 'TV',
  showTitle: '📺 *{name}*\n_{meta}_',
  nextEpisode: 'S{season}E{number} — {airdate}{airtime}',
  infoTitle: '📺 SERIES INFO — {name}',
  ratingValue: '⭐ {rating}/10',
  runtimeValue: '{minutes} min',
  footer: '{botName} • TVMaze',
  infoPlain: '*Status:* {status}\n*Premiered:* {premiered}\n*Ended:* {ended}\n*Network:* {network}\n*Genres:* {genres}\n*Rating:* {rating}{next}',
  nextLine: '\n*Next Episode:* {next}',
  noSummary: 'No summary available.',
  episodeGuideButton: '🎬 Episode Guide',
  officialSiteButton: '▶ Official Site',
  about: '📝 *About*\n\n{summary}',
  aboutFooter: '{botName} • TVMaze • {status}',
  usage: 'Usage: `{prefix}series <name>`\n\nExamples:\n• `{prefix}series breaking bad` — poster, info table, summary\n• `{prefix}series id 169` — jump straight to a TVMaze id\n• From the card: 🎬 Episode Guide → browse episodes',
  seriesFooter: '{botName} • Series',
  noEpisode: 'No episode S{season}E{number} for that show.',
  unaired: 'unaired',
  episodeCaption: '🎬 *{name}*\n_S{season}E{number} • {airdate}{runtime}_',
  runtimeSuffix: ' • {minutes} min',
  noEpisodeData: 'No episode data for that show.',
  noEpisodes: 'No episodes listed yet.',
  episodesText: '🎬 *{count} episodes*{show}\n{note}\nTap one for its card.',
  upcomingFirst: 'Upcoming first, then the latest aired.',
  finalEpisodes: 'The final episodes.',
  episodePickerFooter: '{botName} • Episode Picker',
  pickEpisodeButton: '🎬 Pick an episode',
  episodesTitle: 'Episodes',
  episodeRow: 'S{season}E{number} {name}',
  episodeRowDesc: '{airdate}{upcoming}',
  upcomingSuffix: ' • UPCOMING',
  badId: 'That show ID does not exist.',
  pickerText: '🔍 *{count} series for "{query}"*\nTap one for the full card.',
  pickerFooter: '{botName} • Series Picker',
  pickSeriesButton: '📺 Pick a series',
  seriesTitle: 'Series',
  seriesRow: '{index}. {name}',
  labels: {
    field: 'Field', value: 'Value', status: 'Status', premiered: 'Premiered',
    ended: 'Ended', network: 'Network', genres: 'Genres', rating: 'Rating',
    runtime: 'Runtime', nextEpisode: 'Next Episode',
  },
};

const BASE = 'https://api.tvmaze.com';

async function tvmaze(path) {
  const res = await fetch(BASE + path, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`TVMaze returned HTTP ${res.status}.`);
  return res.json();
}

const stripHtml = (html) => (html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

const fmtDate = (d) => (d ? d : '—');

function networkOf(show) {
  return show.network?.name || show.webChannel?.name || null;
}

async function sendFullCard({ m, sock, show, nextEpisode, prefix }) {
  const p = prefix || '.';
  const poster = show.image?.original || show.image?.medium;
  const meta = [networkOf(show), ...(show.genres || [])].filter(Boolean).join(' • ');

  if (poster) {
    await sock.sendMessage(m.from, {
      image: { url: poster },
      caption: fill(TEXT.showTitle, { name: show.name, meta: meta || TEXT.tvSeries }),
    }, { quoted: m });
  } else {
    await sock.sendMessage(m.from, { text: fill(TEXT.showTitle, { name: show.name, meta: meta || TEXT.tvSeries }) }, { quoted: m });
  }

  const nextLine = nextEpisode
    ? fill(TEXT.nextEpisode, { season: String(nextEpisode.season).padStart(2, '0'), number: String(nextEpisode.number).padStart(2, '0'), airdate: nextEpisode.airdate, airtime: nextEpisode.airtime ? ` ${nextEpisode.airtime}` : '' })
    : null;

  try {
    await richTableCard(sock, m.from, {
      title: fill(TEXT.infoTitle, { name: String(show.name).toUpperCase() }),
      headers: [TEXT.labels.field, TEXT.labels.value],
      rows: [
        [TEXT.labels.status, show.status],
        [TEXT.labels.premiered, fmtDate(show.premiered)],
        [TEXT.labels.ended, fmtDate(show.ended)],
        [TEXT.labels.network, networkOf(show) || '—'],
        [TEXT.labels.genres, (show.genres || []).join(', ') || '—'],
        [TEXT.labels.rating, show.rating?.average ? fill(TEXT.ratingValue, { rating: show.rating.average }) : '—'],
        [TEXT.labels.runtime, show.runtime ? fill(TEXT.runtimeValue, { minutes: show.runtime }) : '—'],
        ...(nextLine ? [[TEXT.labels.nextEpisode, nextLine]] : []),
      ],
      footer: fill(TEXT.footer, { botName: brand.name }),
    }, { quoted: m });
  } catch {
    await sock.sendMessage(m.from, { text: fill(TEXT.infoPlain, {
      status: show.status, premiered: fmtDate(show.premiered), ended: fmtDate(show.ended),
      network: networkOf(show) || '—', genres: (show.genres || []).join(', ') || '—',
      rating: show.rating?.average || '—',
      next: nextLine ? fill(TEXT.nextLine, { next: nextLine }) : '',
    }) }, { quoted: m });
  }

  const summary = stripHtml(show.summary) || TEXT.noSummary;
  const buttons = [
    { kind: 'action', label: TEXT.episodeGuideButton, cmd: `${p}series episodes ${show.id}` },
  ];
  if (show.officialSite) {
    buttons.push({ kind: 'url', label: TEXT.officialSiteButton, url: show.officialSite, useWebview: true });
  }

  await mixedCard(sock, m.from, {
    text: fill(TEXT.about, { summary: summary.length > 900 ? summary.slice(0, 897) + '…' : summary }),
    footer: fill(TEXT.aboutFooter, { botName: brand.name, status: show.status || TEXT.tv }),
  }, buttons, { quoted: m });
}

export default {
  name: 'series',
  aliases: ['tv', 'show', 'tvshow'],
  category: 'general',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const sub = args[0]?.toLowerCase();

    if (!args.length) {
      return await m.reply.info(fill(TEXT.usage, { prefix: p }), fill(TEXT.seriesFooter, { botName: brand.name }));
    }

    await withReactionStatus(m, async () => {
      if (sub === 'ep' && args[1] && args[2] && args[3]) {
        const episodes = await tvmaze(`/shows/${args[1]}/episodes`);
        const ep = episodes.find(e => String(e.season) === String(args[2]) && String(e.number) === String(args[3]));
        if (!ep) return await m.reply.error(fill(TEXT.noEpisode, { season: args[2], number: args[3] }));
        const summary = stripHtml(ep.summary);
        const caption = fill(TEXT.episodeCaption, { name: ep.name, season: String(ep.season).padStart(2, '0'), number: String(ep.number).padStart(2, '0'), airdate: ep.airdate || TEXT.unaired, runtime: ep.runtime ? fill(TEXT.runtimeSuffix, { minutes: ep.runtime }) : '' });
        if (ep.image?.original || ep.image?.medium) {
          await sock.sendMessage(m.from, { image: { url: ep.image?.original || ep.image?.medium }, caption }, { quoted: m });
        } else {
          await sock.sendMessage(m.from, { text: caption }, { quoted: m });
        }
        if (summary) {
          await mixedCard(sock, m.from, { text: summary.slice(0, 900), footer: fill(TEXT.footer, { botName: brand.name }) }, [], { quoted: m });
        }
        return;
      }

      if (sub === 'episodes' && args[1]) {
        const episodes = await tvmaze(`/shows/${args[1]}/episodes`);
        if (!episodes.length) return await m.reply.error(TEXT.noEpisodeData);
        const today = new Date().toISOString().slice(0, 10);
        const aired = episodes.filter(e => e.airdate && e.airdate <= today).slice(-3).reverse();
        const upcoming = episodes.filter(e => e.airdate && e.airdate > today).slice(0, 3);
        const picks = upcoming.length ? [...upcoming, ...aired] : episodes.slice(-6).reverse();
        if (!picks.length) return await m.reply.error(TEXT.noEpisodes);
        const showName = picks[0]?.show?.name || '';
        return await selectMenu(sock, m.from, {
          text: fill(TEXT.episodesText, { count: picks.length, show: showName ? ` — ${showName}` : '', note: upcoming.length ? TEXT.upcomingFirst : TEXT.finalEpisodes }),
          footer: fill(TEXT.episodePickerFooter, { botName: brand.name }),
        }, TEXT.pickEpisodeButton, [
          {
            title: TEXT.episodesTitle,
            rows: picks.slice(0, 10).map(ep => ({
              id: `${p}series ep ${args[1]} ${ep.season} ${ep.number}`,
              title: fill(TEXT.episodeRow, { season: String(ep.season).padStart(2, '0'), number: String(ep.number).padStart(2, '0'), name: ep.name }).slice(0, 60),
              description: fill(TEXT.episodeRowDesc, { airdate: ep.airdate || TEXT.unaired, upcoming: upcoming.some(u => u.id === ep.id) ? TEXT.upcomingSuffix : '' }),
            })),
          },
        ], [], { quoted: m });
      }

      if (sub === 'id' && args[1]) {
        const data = await tvmaze(`/shows/${args[1]}?embed=nextepisode`);
        if (!data?.id) return await m.reply.error(TEXT.badId);
        return await sendFullCard({
          m, sock, show: data,
          nextEpisode: data.status === 'Running' ? data._embedded?.nextepisode : null,
          prefix: p,
        });
      }

      const query = args.join(' ').trim();
      const results = await tvmaze(`/search/shows?q=${encodeURIComponent(query)}`);
      const shows = (results || []).map(r => r.show).filter(Boolean).slice(0, 8);
      if (!shows.length) {
        return await m.reply.error(fill(strings.common.noResults, { query }));
      }
      if (shows.length === 1) {
        const detail = await tvmaze(`/shows/${shows[0].id}?embed=nextepisode`);
        return await sendFullCard({
          m, sock, show: detail,
          nextEpisode: detail.status === 'Running' ? detail._embedded?.nextepisode : null,
          prefix: p,
        });
      }
      return await selectMenu(sock, m.from, {
        text: fill(TEXT.pickerText, { count: shows.length, query }),
        footer: fill(TEXT.pickerFooter, { botName: brand.name }),
      }, TEXT.pickSeriesButton, [
        {
          title: TEXT.seriesTitle,
          rows: shows.slice(0, 6).map((s, idx) => ({
            id: `${p}series id ${s.id}`,
            title: fill(TEXT.seriesRow, { index: idx + 1, name: s.name }).slice(0, 60),
            description: [s.premiered, networkOf(s), s.rating?.average ? `⭐ ${s.rating.average}` : null, s.status].filter(Boolean).join(' • ').slice(0, 60),
          })),
        },
      ], [], { quoted: m, thumbnail: shows[0].image?.original || shows[0].image?.medium });
    });
  },
};
