import { mixedCard } from '../../lib/interactiveKit.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Get random life advice. Usage: .advice",
  couldNotFetchAdvice: "Could not fetch advice: {error}",
  adviceAdvicetext: "✦ *ADVICE* ✦\n\n💭 {adviceText}",
  footerAdviceId: "Advice #{id}",
  labelCopy: "📋 Copy",
  labelAnotherTip: "🔄 Another Tip",
  labelRandomFact: "🎲 Random Fact",
  labelInspiration: "💬 Inspiration",
};

export default {
  name: 'advice',
  aliases: ['tip'],
  category: 'fun',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ sock, m, prefix }) => {
    await withReactionStatus(m, async () => {
      try {
        const res = await fetch('https://api.adviceslip.com/advice', { signal: AbortSignal.timeout(8000) });
        const data = await res.json();
        
        const adviceText = data.slip.advice;
        
        await mixedCard(sock, m.from, {
          text: fill(TEXT.adviceAdvicetext, { adviceText }),
          footer: fill(TEXT.footerAdviceId, { id: (data.slip.id) })
        }, [
          { kind: 'copy', label: TEXT.labelCopy, value: adviceText },
          { kind: 'action', label: TEXT.labelAnotherTip, cmd: `${prefix}advice` },
          { kind: 'action', label: TEXT.labelRandomFact, cmd: `${prefix}fact` },
          { kind: 'action', label: TEXT.labelInspiration,  cmd: `${prefix}quote` }
        ], { quoted: m });
      } catch (err) {
        await m.reply.error(fill(TEXT.couldNotFetchAdvice, { error: (err.message) }));
      }
    });
  }
};
