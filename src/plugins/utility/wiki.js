import { withReactionStatus } from '../../lib/cosmetics.js';
import { richTableCard, actionCardWithAd } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { wikiSearch } from '../../lib/downloader.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Look up a Wikipedia summary. Usage: .wiki <topic>',
  usage: 'Usage: `{prefix}wiki <topic>`\n\nExample: `{prefix}wiki black holes`',
  message: 'WIKIPEDIA',
  message2: 'Summary',
  footer: 'Source: Wikipedia',
  text: '📖 *{title}*\n\n_Tap the thumbnail to read the full Wikipedia article._',
  footer2: '{botName} • Wikipedia',
  label: '🔍 Search Another',
  label2: '🤖 Ask AI More',
  label3: '🌐 Translate',
  body: 'Wikipedia Article',
};

export default {
  name: 'wiki',
  aliases: ['wikipedia'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const query = args.join(' ').trim();
    if (!query) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix }),
        TEXT.message
      );
    }

    await withReactionStatus(m, async () => {
      const result = await wikiSearch(query);
      const thumbnailUrl = await getBrandThumbnail();
      await richTableCard(sock, m.from, {
        title: `📖 ${result.title}`,
        rows: [[TEXT.message2, result.snippet]],
        footer: TEXT.footer,
      }, { quoted: m });

      await actionCardWithAd(sock, m.from, {
        text:   fill(TEXT.text, { title: result.title }),
        footer: fill(TEXT.footer2, { botName: brand.name }),
      }, [
        { label: TEXT.label, cmd: `${prefix}wiki` },
        { label: TEXT.label2,     cmd: `${prefix}ai Tell me more about ${result.title}` },
        { label: TEXT.label3,       cmd: `${prefix}translate` },
      ], {
        title:    `📖 ${result.title}`,
        body:     TEXT.body,
        sourceUrl: result.url,
        thumbnailUrl,
        originalImageUrl: thumbnailUrl,
        renderLargerThumbnail: true,
      }, { quoted: m });
    });
  }
};
