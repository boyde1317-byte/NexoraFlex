/**
 * eightball.js — classic Magic 8-Ball fun command.
 *
 */
import { actionCard } from '../../lib/interactiveKit.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Ask the magic 8-ball a yes/no question.",
  usagePrefixBallQuestion: "Usage: `{prefix}8ball <your question>`",
  titleMagicBall: "🎱 MAGIC 8-BALL",
  magicBallQQuestion: "🎱 *MAGIC 8-BALL*\n\nQ: {question}\nA: {answer}",
  footerAskAnotherQuestionAnytime: "Ask another question anytime",
  labelAskAgain: "Ask Again",
  labelTruth: "Truth",
  labelDare: "Dare",
};

const ANSWERS = [
  // Definitive yes
  'It is certain.',
  'Without a doubt.',
  'Yes, definitely.',
  'You may rely on it.',
  'As I see it, yes.',
  'Most likely.',
  'Outlook good.',
  'Signs point to yes.',
  'Yes.',
  'Absolutely. No question.',
  // Uncertain
  'Reply hazy, try again.',
  'Ask again later.',
  'Better not tell you now.',
  'Cannot predict now.',
  'Concentrate and ask again.',
  'Hmm... the vibes are mixed on this one.',
  'I genuinely cannot decide. Ask me differently.',
  // Definitive no
  "Don't count on it.",
  'My reply is no.',
  'My sources say no.',
  'Outlook not so good.',
  'Very doubtful.',
  'Absolutely not.',
  'Hard no on that one.',
  'Not in a million years.',
];

export default {
  name: 'eightball',
  aliases: ['8ball', '8b'],
  category: 'fun',
  description: TEXT.description,
  cooldown: 2000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const question = args.join(' ').trim();

    if (!question) {
      return await m.reply.info(fill(TEXT.usagePrefixBallQuestion, { prefix: (p) }), TEXT.titleMagicBall);
    }

    const answer = ANSWERS[Math.floor(Math.random() * ANSWERS.length)];

    try {
      return await actionCard(sock, m.from, {
        text:   fill(TEXT.magicBallQQuestion, { question, answer }),
        footer: TEXT.footerAskAnotherQuestionAnytime,
      }, [
        { label: TEXT.labelAskAgain,     cmd: `${p}8ball ${question}` },
        { label: TEXT.labelTruth,        cmd: `${p}truth` },
        { label: TEXT.labelDare,          cmd: `${p}dare` },
      ], { quoted: m });
    } catch (err) {
      console.warn('[eightball] actionCardWithAd failed, using styled fallback:', err.message);
      return await m.reply(asciiBuilder.box(TEXT.titleMagicBall, [
        `Q: ${question}`,
        `A: ${answer}`,
      ]));
    }
  }
};
