/**
 * aki.js — .aki — Akinator guessing game.
 *
 * Ported from luna-md/plugins/game-akinator.js, rebuilt on the SAME
 *     (not supported by the NX dispatcher). The game is played through
 *   - Sessions live in a module-level Map keyed by `${chat}-${sender}`,
 *     original keyed one session per chat).
 *   - One session per player: `.aki start` while a game is running
 */

import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Play Akinator — think of a character and I will guess it. Start with .aki start, then answer .aki yes / no / don't know / maybe / probably not.",
  akinator: "🎩 *AKINATOR*",
  thinkCharacterIWill: "Think of a character and I will guess who it is!",
  startAkiStartThen: "Start with `.aki start`, then answer each question with",
  akiYesAkiNo: "`.aki yes` / `.aki no` / `.aki don't know` / `.aki maybe` / `.aki probably not`.",
  aGameAlreadyRunning: "🎩 A game is already running for you.\n\n{value}",
  noAkinatorGameRunning: "⚠️ No Akinator game running for you. Start one with `.aki start`.",
  akinatorGameStoppedType: "🚪 Akinator game stopped. Type `.aki start` to play again.",
  thatNotAnswerReply: "❓ That is not an answer. Reply with one of:\n{value}\n\nOr `.aki back` / `.aki delete`.",
  akinatorHitErrorError: "❌ Akinator hit an error ({error}). Game stopped — type `.aki start` to try again.",
  akinatorApiErrorStatus: "Akinator API error: {status}",
  labelAkinatorGuessed: "🎉 *AKINATOR GUESSED IT!*",
  labelNameProposition: "👤 *{name_proposition}*",
  labelDescriptionProposition: "{description_proposition}",
  labelPlayAgainAkiStart: "Play again with `.aki start`.",
};

const API = 'https://mr-obito-api.vercel.app/api';

const sessions = new Map();

const ANSWER_MAP = {
  yes: 0,
  no: 1,
  "don't know": 2,
  maybe: 3,
  'probably not': 4,
};

const ANSWER_WORDS = Object.keys(ANSWER_MAP);

function questionText(s, question) {
  return [
    '🎩 *AKINATOR*',
    'Think of a character — a person, an anime character, anyone — and I will guess who it is.',
    '',
    `❓ ${question}`,
    '',
    `📊 Progress: ${Math.floor(s.progression || 0)}%  •  Question ${(s.step ?? 0) + 1}`,
    '',
    'Answer with:',
    '`.aki yes`  •  `.aki no`  •  `.aki don\'t know`',
    '`.aki maybe`  •  `.aki probably not`',
    '`.aki back` to go back  •  `.aki delete` to give up',
  ].join('\n');
}

async function apiPost(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(fill(TEXT.akinatorApiErrorStatus, { status: (res.status) }));
  return res.json();
}

export default {
  name: 'aki',
  aliases: [],
  category: 'games',
  description: TEXT.description,
  cooldown: 2000,
  execute: async ({ m, sock, args }) => {
    const key = `${m.from}-${m.sender}`;
    const input = args.join(' ').toLowerCase().trim();

    // No argument: show the current question, or the intro.
    if (!input) {
      const s = sessions.get(key);
      if (s?.question) return await m.reply(questionText(s, s.question));
      return await m.reply([
        TEXT.akinator,
        TEXT.thinkCharacterIWill,
        '',
        TEXT.startAkiStartThen,
        TEXT.akiYesAkiNo,
      ].join('\n'));
    }

    try {
      if (input === 'start') {
        if (sessions.has(key)) {
          const s = sessions.get(key);
          return await m.reply(fill(TEXT.aGameAlreadyRunning, { value: (questionText(s, s.question || '...')) }));
        }
        const data = await apiPost('/akinator_start');
        const s = {
          session: data.session,
          signature: data.signature,
          step: data.step,
          progression: data.progression,
          question: data.question,
        };
        sessions.set(key, s);
        return await m.reply(questionText(s, data.question));
      }

      const s = sessions.get(key);
      if (!s) {
        return await m.reply(TEXT.noAkinatorGameRunning);
      }

      if (input === 'delete') {
        sessions.delete(key);
        return await m.reply(TEXT.akinatorGameStoppedType);
      }

      if (input === 'back') {
        const data = await apiPost('/akinator_back', {
          session: s.session,
          signature: s.signature,
          step: s.step,
          progression: s.progression,
          cm: 'false',
        });
        s.step = data.step;
        s.progression = data.progression;
        s.question = data.question;
        return await m.reply(questionText(s, data.question));
      }

      if (!(input in ANSWER_MAP)) {
        return await m.reply(fill(TEXT.thatNotAnswerReply, { value: (ANSWER_WORDS.map((w) => `• .aki ${w}`).join('\n')) }));
      }

      const data = await apiPost('/akinator_answer', {
        session: s.session,
        signature: s.signature,
        step: s.step,
        progression: s.progression,
        answer: ANSWER_MAP[input],
        cm: 'false',
        sid: 'NaN',
        question_filter: 'string',
      });

      if (data.name_proposition) {
        sessions.delete(key);
        const caption = [
          TEXT.labelAkinatorGuessed,
          '',
          fill(TEXT.labelNameProposition, { name_proposition: (data.name_proposition) }),
          data.description_proposition ? fill(TEXT.labelDescriptionProposition, { description_proposition: (data.description_proposition) }) : '',
          '',
          TEXT.labelPlayAgainAkiStart,
        ].filter(Boolean).join('\n');
        if (data.photo) {
          try {
            return await sock.sendMessage(m.from, { image: { url: data.photo }, caption }, { quoted: m });
          } catch (_) { /* fall through to text */ }
        }
        return await m.reply(caption);
      }

      s.step = data.step;
      s.progression = data.progression;
      s.question = data.question;
      return await m.reply(questionText(s, data.question));
    } catch (err) {
      console.error('[aki] error:', err.message);
      sessions.delete(key);
      return await m.reply(fill(TEXT.akinatorHitErrorError, { error: (err.message) }));
    }
  },
};
