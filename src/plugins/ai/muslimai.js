/**
 * muslimai.js — Islamic AI chat (ported from OURIN DELUXE V3.4.1
 * ai/muslimai.js, now routed through Groq).
 *
 *   .muslimai <question>   → answer with Quran/Hadith sources
 */
import { muslimAi } from '../../lib/aiapis.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "🕌 Islamic AI — answers with Quran and Hadith sources. Usage: .muslimai <question>",
  askAnythingAboutIslam: "Ask anything about Islam — answered with sourced references.\n\nExample: `{prefix}muslimai what is wudu?`",
  titleMuslimAi: "MUSLIM AI",
  muslimaiCouldNotAnswer: "MuslimAI could not answer: {error}",
};

export default {
  name: 'muslimai',
  aliases: ['islamai', 'askislam'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 8000,

  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const query = args.join(' ').trim();
    if (!query) {
      return await m.reply.info(fill(TEXT.askAnythingAboutIslam, { prefix: (p) }), TEXT.titleMuslimAi);
    }
    await withReactionStatus(m, async () => {
      try {
        const { reply, sources } = await muslimAi(query);
        const sourceLine = sources.length ? `\n\n📚 *Sources:* ${sources.join(' · ')}` : '';
        await m.reply(reply.slice(0, 3800) + sourceLine);
      } catch (err) {
        console.error('[muslimai]', err.message);
        await m.reply.error(fill(TEXT.muslimaiCouldNotAnswer, { error: (err.message) }));
      }
    });
  },
};
