import { withReactionStatus } from '../../lib/cosmetics.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { apkSearch } from '../../lib/downloader.js';
import { formatSize } from '../../lib/text.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Searches for Android APKs.',
  usage: 'Usage: `{prefix}apk <app name>`\n\nExample: `{prefix}apk whatsapp`',
  apkSearchTitle: 'APK SEARCH',
  searching: 'Searching for "{query}"',
  foundResult: 'Found {count} result{results}.',
  apkResultsTitle: '📱 APK RESULTS: {query}',
  app: 'App',
  size: 'Size',
  version: 'Version',
  unofficialRdPartyFooter: 'Unofficial 3rd-party catalog — verify before installing.',
};

const MAX_RESULTS = 6;

export default {
  name: 'apk',
  aliases: ['apkdl'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const query = args.join(' ').trim();
    if (!query) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.apkSearchTitle
      );
    }

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start(fill(TEXT.searching, { query: query }));
      try {
        const results = (await apkSearch(query)).slice(0, MAX_RESULTS);
        await progress.done(fill(TEXT.foundResult, { count: results.length, results: results.length !== 1 ? 's' : '' }));

        // NOTE: carouselMessage (baileysBridge.sendCarousel) is NOT used here —
        // relayMessage resolves successfully even when the recipient's WA
        // client can't render carouselMessage, so a try/catch around
        // sendCarousel never actually catches the failure. richTableCard
        // (buttonsMessage-based) is the reliable path.
        await richTableCard(sock, m.from, {
          title: fill(TEXT.apkResultsTitle, { query: query }),
          headers: [TEXT.app, TEXT.size, TEXT.version],
          rows: results.map(a => [
            a.name.slice(0, 25),
            formatSize(a.size),
            a.version ? `v${a.version}` : '—',
          ]),
          footer: TEXT.unofficialRdPartyFooter,
          buttons: results.slice(0, 3).map(a => ({ kind: 'url', label: `⬇️ ${a.name}`.slice(0, 24), url: a.url })),
        }, { quoted: m });
      } catch (err) {
        await m.reply.error(fill(strings.common.failedAction, { action: 'APK search', error: err.message }));
        throw err;
      }
    });
  }
};
