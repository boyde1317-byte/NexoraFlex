import { actionCard } from '../../lib/interactiveKit.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Get a random dog picture. Usage: .dog",
  couldNotFetchImage: "Could not fetch image: {error}",
  apiFailed: "API failed",
  randomDogWhoGood: "✦ *RANDOM DOG* ✦\n\nWho's a good bot? Here's a good dog. 🐶",
  footerNexoraWoof: "NEXORA • Woof 🐶",
  labelAnotherDog: "🔄 Another Dog",
  labelGetCat: "🐱 Get a Cat",
};

export default {
  name: 'dog',
  aliases: ['dogs', 'woof'],
  category: 'fun',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ sock, m, prefix }) => {
    await withReactionStatus(m, async () => {
      try {
        const res = await fetch('https://api.thedogapi.com/v1/images/search');
        if (!res.ok) throw new Error(TEXT.apiFailed);
        const data = await res.json();
        
        await actionCard(sock, m.from, {
          text: TEXT.randomDogWhoGood,
          image: { url: data[0].url },
          footer: TEXT.footerNexoraWoof
        }, [
          { label: TEXT.labelAnotherDog, cmd: `${prefix}dog` },
          { label: TEXT.labelGetCat,     cmd: `${prefix}cat` }
        ], { quoted: m });
      } catch (err) {
        await m.reply.error(fill(TEXT.couldNotFetchImage, { error: (err.message) }));
      }
    });
  }
};
