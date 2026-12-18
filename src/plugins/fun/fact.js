import { mixedCard } from '../../lib/interactiveKit.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Get a random interesting fact. Usage: .fact",
  couldNotFetchFact: "Could not fetch fact: {error}",
  apiFailed: "API failed",
  didKnowText: "✦ *DID YOU KNOW?* ✦\n\n🧠 {text}",
  footerNexoraFunFacts: "NEXORA • Fun Facts",
  labelCopy: "📋 Copy",
  labelAnotherFact: "🔄 Another Fact",
  labelTriviaGame: "🧠 Trivia Game",
  labelGetAdvice: "💭 Get Advice",
};

export default {
  name: 'fact',
  aliases: ['facts'],
  category: 'fun',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ sock, m, prefix }) => {
    await withReactionStatus(m, async () => {
      try {
        const res = await fetch('https://uselessfacts.jsph.pl/api/v2/facts/random');
        if (!res.ok) throw new Error(TEXT.apiFailed);
        const data = await res.json();
        
        await mixedCard(sock, m.from, {
          text: fill(TEXT.didKnowText, { text: (data.text) }),
          footer: TEXT.footerNexoraFunFacts
        }, [
          { kind: 'copy', label: TEXT.labelCopy, value: data.text },
          { kind: 'action', label: TEXT.labelAnotherFact, cmd: `${prefix}fact` },
          { kind: 'action', label: TEXT.labelTriviaGame,   cmd: `${prefix}trivia` },
          { kind: 'action', label: TEXT.labelGetAdvice,    cmd: `${prefix}advice` }
        ], { quoted: m });
      } catch (err) {
        await m.reply.error(fill(TEXT.couldNotFetchFact, { error: (err.message) }));
      }
    });
  }
};
