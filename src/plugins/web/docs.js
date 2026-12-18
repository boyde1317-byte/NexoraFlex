import { Providers } from '../../lib/webClient.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Search MDN Web Docs.',
  usage: 'Usage: `{prefix}docs <query>`\nExample: `{prefix}docs Array.map`',
  mdnDocsTitle: 'MDN DOCS',
  noDocumentationFound: 'No documentation found.',
  mdnHttpsDeveloperMozilla: '📘 *MDN: {title}*\n\n{summary}\n\n🔗 https://developer.mozilla.org{mdnUrl}',
  mdnDocsFooter: 'NEXORA • MDN Docs',
  copyLink: '📋 Copy Link',
};

export default {
  name: 'docs',
  aliases: ['mdn'],
  category: 'web',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const query = args.join(' ');
    if (!query) return await m.reply.info(fill(TEXT.usage, { prefix: p }), TEXT.mdnDocsTitle);
    
    try {
      const data = await Providers.docs(query);
      if (!data.documents || data.documents.length === 0) {
        return await m.reply.info(TEXT.noDocumentationFound, TEXT.mdnDocsTitle);
      }
      
      const top = data.documents[0];
      const text = fill(TEXT.mdnHttpsDeveloperMozilla, { title: top.title, summary: top.summary, mdnUrl: top.mdn_url });

      await copyResultCard(sock, m.from, {
        text,
        footer: TEXT.mdnDocsFooter,
        copyLabel: TEXT.copyLink,
        copyValue: `https://developer.mozilla.org${top.mdn_url}`
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(strings.common.failedAction, { action: 'Search', error: err.message }));
    }
  }
};
