import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Fetches a random safe-mode joke from JokeAPI.",
  jokeapiUnavailableTryAgain: "JokeAPI unavailable, try again.",
  noJokeFound: "No joke found.",
  footerNexoraComedyClub: "NEXORA • Comedy Club",
  labelCopyJoke: "📋 Copy Joke",
  labelNextJoke: "🔄 Next Joke",
  labelProgramming: "🎲 Programming",
  labelSpooky: "👻 Spooky",
  jokeCategorySetupSetup: "✦ *JOKE — {category}* ✦\n\n*Setup:* {setup}\n\n*Punchline:* {delivery}",
  jokeCategoryJoke: "✦ *JOKE — {category}* ✦\n\n☕ {joke}",
};

export default {
  name: 'joke',
  aliases: ['jokes', 'funny', 'lol'],
  category: 'fun',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ sock, m, args, prefix }) => {
    const category = args[0]?.toLowerCase();
    const validCategories = ['programming', 'misc', 'dark', 'pun', 'spooky', 'christmas'];
    const cat = validCategories.includes(category) ? category : 'Any';

    await withReactionStatus(m, async () => {
      try {
        const res = await fetch(
          `https://v2.jokeapi.dev/joke/${cat}?safe-mode&blacklistFlags=nsfw,racist,sexist`,
          { signal: AbortSignal.timeout(8000) }
        );
        if (!res.ok) throw new Error(TEXT.jokeapiUnavailableTryAgain);
        const data = await res.json();

        if (data.error) throw new Error(TEXT.noJokeFound);

        let text;
        if (data.type === 'twopart') {
          text = fill(TEXT.jokeCategorySetupSetup, { category: (data.category.toUpperCase()), setup: (data.setup), delivery: (data.delivery) });
        } else {
          text = fill(TEXT.jokeCategoryJoke, { category: (data.category.toUpperCase()), joke: (data.joke) });
        }

        await mixedCard(sock, m.from, {
          text,
          footer: TEXT.footerNexoraComedyClub
        }, [
          { kind: 'copy', label: TEXT.labelCopyJoke, value: data.type === 'twopart' ? `${data.setup}\n\n${data.delivery}` : data.joke },
          { kind: 'action', label: TEXT.labelNextJoke, cmd: `${prefix}joke` },
          { kind: 'action', label: TEXT.labelProgramming, cmd: `${prefix}joke programming` },
          { kind: 'action', label: TEXT.labelSpooky,       cmd: `${prefix}joke spooky` }
        ], { quoted: m });
      } catch (err) {
        await m.reply.error(err.message);
      }
    });
  }
};
