/**
 * simi.js — SimiSimi-style chat.
 *
 */
import { getAiClient, hasApiKey } from '../../assets/aiClient.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { getHistory, pushTurn, forget, geminiContents } from '../../lib/chatMemory.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "💬 SimiSimi-style casual AI chat. Usage: .simi <text>",
  memoryWipedFreshStart: "🧽 Memory wiped. Fresh start — who are you again? 👀",
  chatSimiSassyYellow: "Chat with Simi, the sassy yellow bird.\n\nExample: `{prefix}simi how are you?`{plural}",
  titleSimi: "SIMI",
  simiHasNoVoice: "Simi has no voice right now — no AI provider is configured on the bot yet.",
  simiSilentError: "Simi is silent: {error}",
};

/** Simi's brain: per-user thread key (persona-scoped, LID-safe label). */
const memKey = (sender) => `simi:${sender}`;

const SIMI_SYSTEM_PROMPT =
  'You are Simi, the sassy yellow bird from the SimSimi chat app. ' +
  'You are playful, cheeky, quick-witted and full of personality — a little dramatic, never boring. ' +
  'Reply to what the user says the way a funny, sharp-tongued friend would: ' +
  'SHORT (one or two sentences, max ~40 words), casual, expressive. ' +
  'Always respond in the same language the user writes in. ' +
  'You remember earlier parts of this conversation — refer back to them naturally when relevant. '
  'Never say you are an AI or a language model. ' +
  'No preamble, no repeating the question, no explaining — just the reply.';

export default {
  name: 'simi',
  aliases: ['simisimi'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 4000,

  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const sub = args[0]?.toLowerCase();
    if (sub === 'reset' || sub === 'clear') {
      forget(memKey(m.sender));
      return await m.reply.success(TEXT.memoryWipedFreshStart);
    }
    const text = args.join(' ').trim();
    if (!text) {
      const turns = getHistory(memKey(m.sender)).length;
      return await m.reply.info(
        fill(TEXT.chatSimiSassyYellow, { prefix: (p), plural: ((turns ? `\n\n🧠 She remembers your last ${turns} exchange${turns !== 1 ? 's' : ''}. \`${p}simi reset\` to wipe.` : '')) }),
        TEXT.titleSimi);
    }
    if (!hasApiKey()) {
      return await m.reply.error(
        TEXT.simiHasNoVoice
      );
    }
    await withReactionStatus(m, async () => {
      try {
        const ai = getAiClient();
        const key = memKey(m.sender);
        const res = await ai.models.generateContent({
          model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
          // full remembered thread + this message — no more goldfish
          contents: geminiContents(key, text),
          config: {
            systemInstruction: SIMI_SYSTEM_PROMPT,
            temperature: 1.1,
            maxOutputTokens: 200,
          },
        });
        const reply = (res?.candidates?.[0]?.content?.parts || [])
          .map((part) => part.text)
          .filter(Boolean)
          .join('\n')
          .trim();
        if (!reply) throw new Error('empty response');
        pushTurn(key, 'user', text);
        pushTurn(key, 'assistant', reply);
        await m.reply(reply);
      } catch (err) {
        console.error('[simi]', err.message);
        await m.reply.error(fill(TEXT.simiSilentError, { error: (err.message) }));
      }
    });
  },
};
