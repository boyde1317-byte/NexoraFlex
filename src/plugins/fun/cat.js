import { actionCard } from '../../lib/interactiveKit.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Get a random cat picture. Usage: .cat",
  couldNotFetchImage: "Could not fetch image: {error}",
  apiFailed: "API failed",
  randomCatHereCat: "✦ *RANDOM CAT* ✦\n\nHere's a cat to brighten your day. 🐱",
  footerNexoraMeow: "NEXORA • Meow 🐱",
  labelAnotherCat: "🔄 Another Cat",
  labelGetDog: "🐶 Get a Dog",
};

export default {
  name: 'cat',
  aliases: ['cats', 'meow'],
  category: 'fun',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ sock, m, prefix }) => {
    await withReactionStatus(m, async () => {
      try {
        const res = await fetch('https://api.thecatapi.com/v1/images/search', { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(TEXT.apiFailed);
        const data = await res.json();
        
        await actionCard(sock, m.from, {
          text: TEXT.randomCatHereCat,
          image: { url: data[0].url },
          footer: TEXT.footerNexoraMeow
        }, [
          { label: TEXT.labelAnotherCat, cmd: `${prefix}cat` },
          { label: TEXT.labelGetDog,     cmd: `${prefix}dog` }
        ], { quoted: m });
      } catch (err) {
        await m.reply.error(fill(TEXT.couldNotFetchImage, { error: (err.message) }));
      }
    });
  }
};
