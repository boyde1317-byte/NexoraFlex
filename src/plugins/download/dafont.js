import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Search and download fonts from Dafont.',
  status: 'Status {status}',
  useOneOfThese: '*Use One Of These Commands*\n\n1 *{prefix}{command} search [font_name]*\n   To search fonts by name.\n\n2 *{prefix}{command} dl [download_link]*\n   To download a font from a search result link.\n\n*Example:*\n{prefix}{command} search fancy\n{prefix}{command} dl https://dl.dafont.com/dl/?f=fancy_nancy_2',
  whatDoYouWant: 'What do you want to search on Dafont?',
  searching: '🔍 Searching fonts...',
  notFound: 'Font "{query}" not found',
  dafontSearch: '*『 DAFONT SEARCH 』*',
  creatorDownload: '\n\n*{i}. {fontName}*\n✍️ Creator : {creator}\n⬇️ Download : {totalDown}\n🔗 {link}',
  useDlDownloadLink: '\n\nUse:\n*{prefix}{command} dl [download_link]*',
  errorWhileSearchingFonts: 'Error while searching fonts',
  whereIsTheLink: 'Where is the link?',
  invalidLink: 'Invalid link',
  downloading: '⬇️ Downloading font...',
  anErrorOccurred: 'An error occurred: {statusText}',
  failed: 'Failed to download font',
  availableSubcommandsSearchDl: '*Available subcommands:*\n{prefix}{command} search\n{prefix}{command} dl',
};

async function dafontSearch(query) {
  const res = await fetch(`https://www.dafont.com/search.php?q=${encodeURIComponent(query)}`, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(fill(TEXT.status, { status: res.status }));
  const html = await res.text();
  const names = [...html.matchAll(/lv1left dfbg[^>]*>([^<]*)/g)].map((x) => x[1].replace(/\s+/g, ' ').trim());
  const links = [...html.matchAll(/<a[^>]*class="dl"[^>]*href="([^"]+)"/g)].map((x) => x[1]);
  const counts = [...html.matchAll(/class="light"[^>]*>([^<]*)/g)].map((x) => x[1].trim());
  const result = [];
  for (let i = 0; i < names.length && i < links.length; i++) {
    const [name, creator] = names[i].split(' by ');
    result.push({
      name: (name || '').trim(),
      creator: (creator || '-').trim(),
      total_down: counts[i] || '-',
      link: links[i].startsWith('http') ? links[i] : `https:${links[i]}`,
    });
  }
  return result;
}

export default {
  name: 'dafont',
  aliases: [],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix, commandName }) => {
    const cmd = commandName || 'dafont';
    const sub = (args[0] || '').toLowerCase();
    if (!sub) {
      return m.reply(fill(TEXT.useOneOfThese, { prefix: prefix, command: cmd }));
    }
    if (sub === 'search') {
      if (!args[1]) return m.reply(TEXT.whatDoYouWant);
      const query = args[1];
      try {
        await m.reply(TEXT.searching);
        const result = await dafontSearch(query);
        if (!result.length) return m.reply(fill(TEXT.notFound, { query: query }));
        let teks = TEXT.dafontSearch;
        result.slice(0, 10).forEach((font, i) => {
          teks += fill(TEXT.creatorDownload, { i: i + 1, fontName: font.name, creator: font.creator, totalDown: font.total_down, link: font.link });
        });
        teks += fill(TEXT.useDlDownloadLink, { prefix: prefix, command: cmd });
        return m.reply(teks);
      } catch (e) {
        console.error('[dafont]', e);
        return m.reply(TEXT.errorWhileSearchingFonts);
      }
    }
    if (sub === 'dl') {
      if (!args[1]) return m.reply(TEXT.whereIsTheLink);
      const url = args[1];
      if (!url.startsWith('https://dl.dafont.com/')) return m.reply(TEXT.invalidLink);
      try {
        await m.reply(TEXT.downloading);
        const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
        if (!res.ok) throw new Error(fill(TEXT.anErrorOccurred, { statusText: res.statusText }));
        const buffer = Buffer.from(await res.arrayBuffer());
        const name = url.split('=').pop();
        await sock.sendMessage(m.from, {
          document: buffer,
          mimetype: 'application/zip',
          fileName: `${name}.zip`,
        }, { quoted: m });
      } catch (e) {
        console.error('[dafont]', e);
        return m.reply(TEXT.failed);
      }
      return;
    }
    return m.reply(fill(TEXT.availableSubcommandsSearchDl, { prefix: prefix, command: cmd }));
  },
};
