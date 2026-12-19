// Edit text here
const TEXT = {
  description: 'Get a user\'s profile picture — tag them, reply to them, or give a number.',
  usage: '🖼️ Tag a user, reply to their message, or give a number: {prefix}getpp @user',
  noPic: '⨯ No profile picture found — it may be private or not set.',
  caption: '🖼️ Profile picture of @{number}',
};

export default {
  name: 'getpp',
  aliases: ['pp', 'profilepic', 'getprofilepic'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 3000,

  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    let target = m.msg?.contextInfo?.mentionedJid?.[0]
      || m.quoted?.sender
      || (args[0] ? `${args[0].replace(/\D/g, '')}@s.whatsapp.net` : null);
    if (!target || target === '@s.whatsapp.net') {
      return m.reply(TEXT.usage.replace('{prefix}', p));
    }
    try {
      const url = await sock.profilePictureUrl(target, 'image');
      if (!url) return m.reply(TEXT.noPic);
      const number = target.split('@')[0];
      await sock.sendMessage(m.from, {
        image: { url },
        caption: TEXT.caption.replace('{number}', number),
        mentions: [target],
      }, { quoted: m });
    } catch {
      await m.reply(TEXT.noPic);
    }
  },
};
