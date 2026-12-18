/**
 * feelbetter.js — empathetic "healing" chat (ported from OURIN DELUXE V3.4.1
 * ai/feelbetter.js —
 * streams supportive responses and remembers context per user).
 *
 *   .feelbetter <text>   → a supportive ear
 */
import { feelBetter } from '../../lib/aiapis.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { getHistory, pushTurn, forget } from '../../lib/chatMemory.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "💚 A supportive AI listener when you need to vent. Usage: .feelbetter <text>",
  sessionClearedWeCan: "🧵 Session cleared. We can start over whenever you are ready. 💚",
  sometimesJustNeedSomeone: "Sometimes you just need someone to listen. This one talks back, kindly.\n\nExample: `{prefix}feelbetter had a rough day at work`\n\nIt remembers your conversation, so you can keep talking.",
  titleFeelBetter: "FEEL BETTER",
  couldNotReachListener: "Could not reach the listener: {error}",
};

/** Healing thread key (persona-scoped). */
const memKey = (jid) => `feelbetter:${jid}`;

export default {
  name: 'feelbetter',
  aliases: ['feeb', 'feelbetterbot', 'healing'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 6000,

  execute: async ({ m, args, sender, prefix }) => {
    const p = prefix || '.';
    const sub = args[0]?.toLowerCase();
    if (sub === 'reset' || sub === 'clear') {
      forget(memKey(sender));
      return await m.reply.success(TEXT.sessionClearedWeCan);
    }
    const text = args.join(' ').trim();
    if (!text) {
      return await m.reply.info(
        fill(TEXT.sometimesJustNeedSomeone, { prefix: (p) }),
        TEXT.titleFeelBetter
      );
    }
    await withReactionStatus(m, async () => {
      try {
        const id = `nexora-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        const key = memKey(sender);
        const convo = getHistory(key).map((t) => ({ role: t.role, content: t.text }));
        convo.push({ role: 'user', content: text });
        const reply = await feelBetter(convo, id);
        pushTurn(key, 'user', text);
        pushTurn(key, 'assistant', reply);
        await m.reply(reply);
      } catch (err) {
        console.error('[feelbetter]', err.message);
        await m.reply.error(fill(TEXT.couldNotReachListener, { error: (err.message) }));
      }
    });
  },
};
