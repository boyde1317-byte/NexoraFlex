/**
 * gemini.js — .gemini — ask Gemini through its web endpoint, no API key.
 *
 * The command half of src/lib/geminiWeb.js. Each chat keeps its own thread:
 * the packed session (cookies + conversation ids) lives in a module Map keyed
 * by chat jid, so a follow-up question continues the same conversation and
 * `.gemini reset` starts a new one.
 *
 * This is the anonymous web endpoint, not the paid API. Google can change or
 * block it without notice, and heavy use gets throttled, so the reply says so
 * instead of pretending the bot is broken. `.ai` (Groq) remains the dependable
 * path; this is the second opinion.
 *
 * Usage:
 *   .gemini <question>      ask, continuing this chat's thread
 *   .gemini reset           forget the thread and start fresh
 */
import { geminiChat } from '../../lib/geminiWeb.js';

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

const USAGE = [
  '✨ *GEMINI*',
  '',
  '• `.gemini <question>` — ask, and follow-ups stay in the same thread',
  '• `.gemini reset` — start a new thread',
  '',
  '_Web endpoint, no API key. Rate limited by Google, not by us._',
].join('\n');

export default {
  name: 'gemini',
  aliases: ['gweb', 'askgemini'],
  category: 'ai',
  description: 'Ask Gemini through the web endpoint (no API key). Usage: .gemini <question> | .gemini reset',
  cooldown: 8000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const text = String(args.join(' ') || '').trim();

    if (!text) return m.reply(USAGE);

    if (/^(reset|clear|new|forget)$/i.test(text)) {
      sessions.delete(m.from);
      return m.reply('🧹 Thread cleared. The next question starts fresh.');
    }

    const { status, response, sessionId } = await geminiChat(text, {
      sessionId: sessions.get(m.from),
    });

    if (sessionId) remember(m.from, sessionId);

    if (!response) {
      return m.reply.error(
        `Gemini returned nothing (HTTP ${status}). The web endpoint throttles anonymous use — try again in a minute, or use \`${p}ai\` instead.`
      );
    }

    return m.reply(response);
  },
};
