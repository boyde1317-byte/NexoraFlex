/**
 * angka.js — .guessnumber <0-9> — guess the number, win XP.
 *
 * Ported from LUNA MD plugins/fun-angka.js.
 * Differences from the LUNA original:
 *   - `global.db.data.users[m.sender].exp` -> the house user record:
 *     persisted with `db.save()`.
 */
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Guess the number 0-9 and win XP. Usage: .guessnumber 5",
  enterNumberBetweenExample: "⚠️ Enter a number between 0 and 9!\nExample: {prefix}{cmd} 5",
  guessNumberNumberGuess: "*「 🎲 GUESS THE NUMBER 」*\n\n🎯 Your Number : *{guess}*\n🤖 Bot Number  : *{botNumber}*\n\n{value}\n🎁 You got *+{bonus} XP!*",
};

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

export default {
  name: 'guessnumber',
  aliases: ['guess', 'guessnum'],
  category: 'fun',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, args, db, prefix, commandName }) => {
    const cmd = commandName || 'guessnumber';
    const guess = args[0];
    if (!guess || !DIGITS.includes(guess)) {
      return m.reply(fill(TEXT.enterNumberBetweenExample, { prefix, cmd }));
    }
    const botNumber = pickRandom(DIGITS);
    const correct = guess === botNumber;
    const bonus = correct
      ? Math.floor(Math.random() * 201) + 100
      : Math.floor(Math.random() * 100) + 1;
    const user = db.getUser(m.sender);
    user.xp = (user.xp || 0) + bonus;
    db.save();
    return m.reply(
      fill(TEXT.guessNumberNumberGuess, { guess, botNumber, value: (correct ? '✅ Your guess is **CORRECT!**' : '❌ Your guess is **WRONG!**'), bonus })
    );
  },
};
