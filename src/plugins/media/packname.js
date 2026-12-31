import sticker, { getInput } from './sticker.js';

// Edit text here
const TEXT = {
  description: 'Set your sticker pack name. Usage: .packname My Pack | Author',
  usage: 'Usage: `{prefix}packname My Pack` or `{prefix}packname My Pack | Author`',
  set: '✅ Sticker pack: *{pack}*{author}',
};
export default {
  name: 'packname',
  aliases: ['setpack', 'stickerpack', 'setpackname'],
  category: 'media',
  description: TEXT.description,
  cooldown: 2000,
  permissions: { owner: true },
  execute: async (ctx) => {
    const { sock, m, args, prefix, db } = ctx;
    const raw = (args || []).join(' ').trim();
    if (!raw) return m.reply(TEXT.usage.replace('{prefix}', prefix || '.'));
    const [pack, author] = raw.split('|').map(x => x.trim());
    db.setSessionSettings(sock, { stickerPack: pack, ...(author ? { stickerAuthor: author } : {}) });
    if (getInput(m)) return sticker.execute({ ...ctx, args: [pack, ...(author ? [`--author=${author}`] : [])] });
    return m.reply(TEXT.set.replace('{pack}', pack).replace('{author}', author ? ` by ${author}` : ''));
  },
};
