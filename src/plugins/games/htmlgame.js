/**
 * htmlgame.js — in-chat HTML5 games via GenAIaeacdsnwHtmlPrimitive.
 *
 */
import { selectMenu } from '../../lib/interactiveKit.js';
import { HTML_GAMES, sendHtmlGame } from '../../lib/htmlGames.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "🎮 In-chat HTML5 games. Usage: .game [dino/chess/mbim/plane/ttc/calc/monitor]",
  unknownGameNameAvailable: "Unknown game: *\"{name}\"*\n\nAvailable: {keys}\n\n_Usage: {prefix}game <name>_",
  nexoraChatGamesReal: "🎮 *NEXORA In-Chat Games*\n\nReal HTML5 games rendered inside the message — tap and play. No browser needed.",
  footerNexoraHtmlGamesGenaiaeacdsnwhtmlprim: "NEXORA • HTML Games • GenAIaeacdsnwHtmlPrimitive",
  titleGamesTools: "Games & Tools",
};

export default {
  name: 'game',
  aliases: ['htmlgame'], // 'play' reserved for the YouTube music downloader
  category: 'games',
  description: TEXT.description,
  cooldown: 5000,

  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';

    if (!args[0]) {
      const rows = Object.entries(HTML_GAMES).map(([key, g]) => ({
        id: `${p}game ${key}`,
        title: g.title,
        description: g.desc,
      }));
      return await selectMenu(sock, m.from, {
        text: TEXT.nexoraChatGamesReal,
        footer: TEXT.footerNexoraHtmlGamesGenaiaeacdsnwhtmlprim,
      }, '🎮 Choose a game', [{ title: TEXT.titleGamesTools, rows }], [], { quoted: m });
    }

    const name = args[0].toLowerCase();
    const result = await sendHtmlGame(sock, m.from, { game: name, quoted: m });

    if (!result.ok) {
      const keys = Object.entries(HTML_GAMES)
        .map(([k, g]) => `${k}${g.alias ? ` (${g.alias})` : ''}`)
        .join(', ');
      return await m.reply.error(
        fill(TEXT.unknownGameNameAvailable, { name, keys, prefix: (p) })
      );
    }
  },
};
