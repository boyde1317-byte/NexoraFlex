/**
 * gemini.js — .gemini — ask Gemini through its web endpoint, no API key.
 *
 * the packed session (cookies + conversation ids) lives in a module Map keyed
 * block it without notice, and heavy use gets throttled, so the reply says so
 */
import { geminiChat } from '../../lib/geminiWeb.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Ask Gemini through the web endpoint (no API key). Usage: .gemini <question> | .gemini reset",
  threadClearedNextQuestion: "🧹 Thread cleared. The next question starts fresh.",
  geminiReturnedNothingHttp: "Gemini returned nothing (HTTP {status}). The web endpoint throttles anonymous use — try again in a minute, or use `{prefix}ai` instead.",
  usage: "✨ *GEMINI*\n\n• `.gemini <question>` — ask, and follow-ups stay in the same thread\n• `.gemini reset` — start a new thread\n\n_Web endpoint, no API key. Rate limited by Google, not by us._",
};

/** chat jid -> packed session. Bounded so a busy bot cannot grow forever. */
const sessions = new Map();
const MAX_SESSIONS = 200;

function remember(jid, sessionId) {
  if (!sessionId) return;

  if (sessions.has(jid)) sessions.delete(jid);
  sessions.set(jid, sessionId);

  while (sessions.size > MAX_SESSIONS) {
    sessions.delete(sessions.keys().next().value);
  }
}

const USAGE = TEXT.usage;

export default {
  name: 'gemini',
  aliases: ['gweb', 'askgemini'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const text = String(args.join(' ') || '').trim();

    if (!text) return m.reply(USAGE);

    if (/^(reset|clear|new|forget)$/i.test(text)) {
      sessions.delete(m.from);
      return m.reply(TEXT.threadClearedNextQuestion);
    }

    const { status, response, sessionId } = await geminiChat(text, {
      sessionId: sessions.get(m.from),
    });

    if (sessionId) remember(m.from, sessionId);

    if (!response) {
      return m.reply.error(
        fill(TEXT.geminiReturnedNothingHttp, { status, prefix: (p) })
      );
    }

    return m.reply(response);
  },
};
