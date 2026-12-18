
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Search GitHub repositories. Usage: .githubsearch <repo name>',
  message: '⚠️ Please enter the name of a GitHub repository.\n\nExample: {prefix}githubsearch NexoraFlex',
  empty: '❌ No results found for: *{query}*',
  message2: '*GITHUB - SEARCH*',
  message3: '🍬 *Name:* {name}',
  message4: '👑 *Owner:* {creator}',
  message5: '🌟 *Stars:* {stars}',
  message6: '🔖 *Forks:* {forks}',
  message7: '📜 *Description:* {result}',
  message8: '📆 *Created:* {createdAt}',
  message9: '🔗 *Link:* {cloneUrl}',
  message10: '❌ Error: {error}',
  noDescription: 'No description',
};
/**
 * githubsearch.js — .githubsearch / .gbsearch <query> — GitHub repo search.
 *
 * Ported from luna-md/plugins/githubsearch.js. Uses global fetch (no
 * node-fetch in NX deps) against the same keyless dark-core-api endpoint.
 * Reply shape and thumbnail image kept from the original.
 */

export default {
  name: 'githubsearch',
  aliases: ['gbsearch'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args, prefix }) => {
    const query = args.join(' ').trim();
    if (!query) return await m.reply(fill(TEXT.message, { prefix: prefix || '.' }));

    try {
      await m.react('🔍').catch(() => {});

      const api = `https://dark-core-api.vercel.app/api/search/github?key=api&text=${encodeURIComponent(query)}`;
      const res = await fetch(api, { signal: AbortSignal.timeout(15000) });
      const json = await res.json();

      if (!json.results || json.results.length === 0) {
        return await m.reply(fill(TEXT.empty, { query }));
      }

      const result = json.results[0];
      const txt = [
        TEXT.message2,
        '',
        fill(TEXT.message3, { name: result.name }),
        fill(TEXT.message4, { creator: result.creator }),
        fill(TEXT.message5, { stars: result.stars }),
        fill(TEXT.message6, { forks: result.forks }),
        fill(TEXT.message7, { result: result.description || TEXT.noDescription }),
        fill(TEXT.message8, { createdAt: result.createdAt }),
        fill(TEXT.message9, { cloneUrl: result.cloneUrl }),
      ].join('\n');

      const img = 'https://files.catbox.moe/oc4myc.png';
      await sock.sendMessage(m.from, { image: { url: img }, caption: txt }, { quoted: m })
        .catch(async () => { await m.reply(txt); });
      await m.react('✅').catch(() => {});
    } catch (err) {
      console.error('[githubsearch]', err.message);
      await m.reply(fill(TEXT.message10, { error: err.message }));
      await m.react('✖️').catch(() => {});
    }
  },
};
