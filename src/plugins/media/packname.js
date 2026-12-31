// Edit text here
const TEXT = {
  description: 'Set your sticker pack name. Usage: .packname My Pack | Author',
  usage: 'Usage: `{prefix}packname My Pack` or `{prefix}packname My Pack | Author`',
  set: '✅ Sticker pack: *{pack}*{author}',
};
export default {
  name: 'packname',
  aliases: ['setpack', 'stickerpack'],
  category: 'media',
  description: TEXT.description,
  cooldown: 2000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, prefix, db }) => {
    const raw = (args || []).join(' ').trim();
    if (!raw) return m.reply(TEXT.usage.replace('{prefix}', prefix || '.'));
    const [pack, author] = raw.split('|').map(x => x.trim());
    db.setSessionSettings(sock, { stickerPack: pack, ...(author ? { stickerAuthor: author } : {}) });
    return m.reply(TEXT.set.replace('{pack}', pack).replace('{author}', author ? ` by ${author}` : ''));
  },
};
