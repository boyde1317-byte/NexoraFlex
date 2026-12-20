// Edit text here
const TEXT = {
  description: 'Get a group ID from its invite link, or the current group.',
  usage: '🔗 Send a group invite link: {prefix}groupid https://chat.whatsapp.com/xxxx',
  result: '🆔 *{subject}*\nID: `{id}`\nMembers: {size}',
  failed: '⨯ Could not read that invite link — it may be expired or revoked.',
};

export default {
  name: 'groupid',
  aliases: ['gid', 'checkgroupid'],
  category: 'group',
  description: TEXT.description,
  cooldown: 3000,

  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const link = args.join(' ');
    const code = link.match(/chat\.whatsapp\.com\/([A-Za-z0-9]+)/)?.[1]
      || (/^[A-Za-z0-9]{20,}$/.test(link.trim()) ? link.trim() : null);
    if (!code) {
      if (m.isGroup) {
        const meta = await sock.groupMetadata(m.from).catch(() => null);
        return m.reply(TEXT.result
          .replace('{subject}', meta?.subject || 'This group')
          .replace('{id}', m.from)
          .replace('{size}', meta?.participants?.length ?? '?'));
      }
      return m.reply(TEXT.usage.replace('{prefix}', p));
    }
    try {
      const info = await sock.groupGetInviteInfo(code);
      await m.reply(TEXT.result
        .replace('{subject}', info.subject || 'Group')
        .replace('{id}', info.id)
        .replace('{size}', info.size ?? '?'));
    } catch {
      await m.reply(TEXT.failed);
    }
  },
};
