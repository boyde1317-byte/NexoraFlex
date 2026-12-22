// Edit text here
const TEXT = {
  description: 'React to a channel post via Omegatech (owner only). Usage: .chreact <channel post link> <emojis>',
  usage: 'Usage: `.chreact <channel post link> <emojis>`\nExample: `.chreact https://whatsapp.com/channel/xxxxx/123 🔥🤩❤️`',
  sent: '{emojis} Reactions sent: {ok}/{total}\n\n📢 {channel}',
  failed: '⨯ All reaction engines failed: {error}',
};

const ENGINES = [
  (url, emoji) => `https://api.omegatech.app/api/Fun/Rch?action=react&url=${encodeURIComponent(url)}&emoji=${encodeURIComponent(emoji)}`,
  (url, emoji) => `https://api.omegatech.app/api/fun/ReactCH?action=react&url=${encodeURIComponent(url)}&reaction=${encodeURIComponent(emoji)}`,
  (url, emoji) => `https://api.omegatech.app/api/tools/react-channel?action=react&url=${encodeURIComponent(url)}&emojis=${encodeURIComponent(emoji)}`,
];

async function reactOne(url, emoji) {
  let lastError = 'unknown';
  for (const engine of ENGINES) {
    try {
      const res = await fetch(engine(url, emoji), { signal: AbortSignal.timeout(45000) });
      const json = await res.json().catch(() => null);
      if (json?.success) return { ok: true, channel: json.data?.channel?.name };
      lastError = json?.error || json?.message || `HTTP ${res.status}`;
    } catch (e) {
      lastError = e.message;
    }
  }
  return { ok: false, error: lastError };
}

export default {
  name: 'chreact',
  aliases: ['omegareact'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 5000,
  execute: async ({ m, args }) => {
    const url = args.find(a => a.includes('whatsapp.com/channel/'));
    const raw = args.filter(a => a !== url).join('').replace(/,/g, '') || '❤️';
    if (!url) return m.reply(TEXT.usage);
    const emojis = [...new Intl.Segmenter().segment(raw)].map(s => s.segment).slice(0, 20);
    let ok = 0;
    let channel = 'Channel';
    let lastError = '';
    for (const emoji of emojis) {
      const r = await reactOne(url, emoji);
      if (r.ok) { ok++; if (r.channel) channel = r.channel; }
      else lastError = r.error;
    }
    if (!ok) return m.reply(TEXT.failed.replace('{error}', lastError));
    await m.reply(TEXT.sent
      .replace('{emojis}', emojis.join(''))
      .replace('{ok}', ok)
      .replace('{total}', emojis.length)
      .replace('{channel}', channel));
  },
};
