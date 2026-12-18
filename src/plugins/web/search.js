import { Providers } from '../../lib/webClient.js';
import { copyResultCard, actionCardWithAd } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Search the web using DuckDuckGo.',
  usage: 'Usage: `{prefix}search <query>`',
  webSearchTitle: 'WEB SEARCH',
  searchResults: '🔍 *SEARCH RESULTS: {query}*\n\n',
  related: '*Related:*\n{topics}',
  noDirectAbstractFound: 'No direct abstract found for this query.',
  duckDuckGoFooter: 'NEXORA • DuckDuckGo',
  searchAgain: '🔍 Search Again',
  wikiLookup: '📖 Wiki Lookup',
  askAi: '🤖 Ask AI',
  title: '🔍 {query}',
  duckDuckGoSearchResults: 'DuckDuckGo Search Results',
  failed: 'Failed to fetch search results: {error}',
};

export default {
  name: 'search',
  category: 'web',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const query = args.join(' ');
    if (!query) return await m.reply.info(fill(TEXT.usage, { prefix: p }), TEXT.webSearchTitle);
    
    try {
      const result = await Providers.search(query);
      
      let text = fill(TEXT.searchResults, { query: query });
      if (result.AbstractText) {
        text += `${result.AbstractText}\n\n`;
      }
      
      if (result.RelatedTopics && result.RelatedTopics.length > 0) {
        const topics = result.RelatedTopics.slice(0, 5).filter(t => t.Text);
        if (topics.length > 0) {
          text += fill(TEXT.related, { topics: topics.map(t => `• ${t.Text}`).join('\n') });
        }
      }
      
      if (!result.AbstractText && (!result.RelatedTopics || result.RelatedTopics.length === 0)) {
        text += TEXT.noDirectAbstractFound;
      }

      const thumbnailUrl = await getBrandThumbnail();
      const searchUrl = `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;
      await actionCardWithAd(sock, m.from, {
        text,
        footer: TEXT.duckDuckGoFooter,
      }, [
        { label: TEXT.searchAgain, cmd: `${prefix || '.'}search` },
        { label: TEXT.wikiLookup,     cmd: `${prefix || '.'}wiki ${query}` },
        { label: TEXT.askAi,           cmd: `${prefix || '.'}ai ${query}` },
      ], {
        title:    fill(TEXT.title, { query: query.toUpperCase() }),
        body:     TEXT.duckDuckGoSearchResults,
        sourceUrl: searchUrl,
        thumbnailUrl,
        originalImageUrl: thumbnailUrl,
        renderLargerThumbnail: false,
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
