/**
 * funpack.js — .funpack <brat|meme|ai|spotify> ... — fun grab-bag.
 *
 * Ported from luna-md/plugins/fun.js. ADAPTATION: the LUNA original
 */

import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Fun grab-bag: brat stickers, memes, quick AI answers, Spotify downloads. Usage: .funpack <brat|meme|ai|spotify> ...",
  examplePrefixFunpackBrat: "Example: {prefix}funpack brat hello",
  makingBratSticker: "⏳ Making brat sticker...",
  examplePrefixFunpackMeme: "Example: {prefix}funpack meme top text|bottom text",
  askSomething: "Ask something...",
  nexoraMdThinking: "⏳ NEXORA MD is thinking...",
  ansNexoraMd: "{ans}\n\nNEXORA MD",
  aiErrorNexoraMd: "AI error\n\nNEXORA MD",
  examplePrefixFunpackSpotify: "Example: {prefix}funpack spotify https://open.spotify.com/track/xxx",
  downloadingSpotify: "⏳ Downloading Spotify...",
  couldNotDownloadSpotify: "❌ Could not download that Spotify track.",
  captionNexoraMd: "NEXORA MD",
  labelFunpackPickOne: "🎲 *FUNPACK* — pick one:",
  labelPrefixFunpackBratText: "• {prefix}funpack brat <text> — brat sticker",
  labelPrefixFunpackMemeTop: "• {prefix}funpack meme <top>|<bottom> — meme image",
  labelPrefixFunpackAiQuestion: "• {prefix}funpack ai <question> — quick AI answer",
  labelPrefixFunpackSpotifyTrack: "• {prefix}funpack spotify <track url> — Spotify audio",
};

async function fetchJson(url, timeoutMs = 20000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  return res.json();
}

export default {
  name: 'funpack',
  aliases: [],
  category: 'fun',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const sub = (args[0] || '').toLowerCase();
    const rest = args.slice(1).join(' ').trim();
    const usage = [
      TEXT.labelFunpackPickOne,
      '',
      fill(TEXT.labelPrefixFunpackBratText, { prefix: (p) }),
      fill(TEXT.labelPrefixFunpackMemeTop, { prefix: (p) }),
      fill(TEXT.labelPrefixFunpackAiQuestion, { prefix: (p) }),
      fill(TEXT.labelPrefixFunpackSpotifyTrack, { prefix: (p) }),
    ].join('\n');

    if (sub === 'brat') {
      if (!rest) return await m.reply(fill(TEXT.examplePrefixFunpackBrat, { prefix: (p) }));
      await m.reply(TEXT.makingBratSticker);
      const res = await fetch(`https://brat.siputzx.my.id/api/brat?text=${encodeURIComponent(rest)}`, { signal: AbortSignal.timeout(20000) });
      const buf = Buffer.from(await res.arrayBuffer());
      return await sock.sendMessage(m.from, { sticker: buf }, { quoted: m });
    }

    if (sub === 'meme') {
      const [top, bottom] = rest.split('|');
      if (!top) return await m.reply(fill(TEXT.examplePrefixFunpackMeme, { prefix: (p) }));
      const link = `https://api.memegen.link/images/custom/${encodeURIComponent(top.trim())}/${encodeURIComponent((bottom || ' ').trim())}.png?background=https://i.imgflip.com/1bij.jpg`;
      return await sock.sendMessage(m.from, { image: { url: link }, caption: TEXT.captionNexoraMd }, { quoted: m });
    }

    if (sub === 'ai' || sub === 'gpt') {
      if (!rest) return await m.reply(TEXT.askSomething);
      await m.reply(TEXT.nexoraMdThinking);
      let ans = null;
      try {
        const r = await fetchJson(`https://api.siputzx.my.id/api/ai/gpt?text=${encodeURIComponent(rest)}`);
        ans = r?.result || r?.data || null;
      } catch (_) {}
      if (ans) return await m.reply(fill(TEXT.ansNexoraMd, { ans }));
      return await m.reply(TEXT.aiErrorNexoraMd);
    }

    if (sub === 'spotify') {
      const url = args[1] || '';
      if (!url) return await m.reply(fill(TEXT.examplePrefixFunpackSpotify, { prefix: (p) }));
      await m.reply(TEXT.downloadingSpotify);
      const r = await fetchJson(`https://api.siputzx.my.id/api/d/spotify?url=${encodeURIComponent(url)}`);
      const link = r?.data?.url || r?.result?.download || null;
      if (link) return await sock.sendMessage(m.from, { audio: { url: link }, mimetype: 'audio/mpeg' }, { quoted: m });
      return await m.reply(TEXT.couldNotDownloadSpotify);
    }

    return await m.reply(usage);
  },
};
