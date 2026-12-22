// Edit text here
const TEXT = {
  description: 'React to a channel post via Omegatech (owner only). Usage: .chreact <channel post link> <emoji>',
  usage: 'Usage: `.chreact <channel post link> <emoji>`\nExample: `.chreact https://whatsapp.com/channel/xxxxx/123 😁`',
  sent: '{emoji} Reaction sent\n\n📢 {channel}\n👥 {subs} subscribers',
  failed: '⨯ Reaction failed: {error}',
};

export default {
  name: 'chreact',
  aliases: ['omegareact'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 5000,
  execute: async ({ m, args }) => {
    const url = args.find(a => a.includes('whatsapp.com/channel/'));
    const emoji = args.filter(a => a !== url).join(' ').trim() || '❤️';
    if (!url) return m.reply(TEXT.usage);
    try {
      const api = `https://api.omegatech.app/api/Fun/Rch?action=react&url=${encodeURIComponent(url)}&emoji=${encodeURIComponent(emoji)}`;
      const res = await fetch(api, { signal: AbortSignal.timeout(30000) });
      const json = await res.json().catch(() => null);
      if (!json?.success) throw new Error(json?.message || json?.data?.message || `HTTP ${res.status}`);
      const ch = json.data?.channel || {};
      await m.reply(TEXT.sent
        .replace('{emoji}', emoji)
        .replace('{channel}', ch.name || 'Channel')
        .replace('{subs}', ch.subscribers ?? '?'));
    } catch (e) {
      await m.reply(TEXT.failed.replace('{error}', e.message));
    }
  },
};
