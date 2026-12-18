import { mixedCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Play Rock Paper Scissors. Usage: .rps [rock/paper/scissors]",
  rockPaperScissorsChoose: "✦ *ROCK PAPER SCISSORS* ✦\n\nChoose your weapon. I promise not to cheat. ⚡",
  footerNexoraRockPaperScissors: "NEXORA • Rock Paper Scissors",
  labelRock: "🪨 Rock",
  labelPaper: "📄 Paper",
  labelScissors: "✂️ Scissors",
  rockPaperScissorsChose: "✦ *ROCK PAPER SCISSORS* ✦\n\nYou chose: {emojis}\nI chose: {emojis2}\n\n*{result}*",
};

export default {
  name: 'rps',
  aliases: ['rockpaperscissors'],
  category: 'games',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const choices = ['rock', 'paper', 'scissors'];
    const emojis = { rock: '🪨', paper: '📄', scissors: '✂️' };
    
    if (!args[0] || !choices.includes(args[0].toLowerCase())) {
      return await mixedCard(sock, m.from, {
        text: TEXT.rockPaperScissorsChoose,
        footer: TEXT.footerNexoraRockPaperScissors
      }, [
        { kind: 'action', label: TEXT.labelRock, cmd: `${p}rps rock` },
        { kind: 'action', label: TEXT.labelPaper, cmd: `${p}rps paper` },
        { kind: 'action', label: TEXT.labelScissors, cmd: `${p}rps scissors` }
      ], { quoted: m });
    }
    
    const userChoice = args[0].toLowerCase();
    const botChoice = choices[Math.floor(Math.random() * choices.length)];
    
    let result = '';
    if (userChoice === botChoice) result = 'It\'s a tie! 🤝';
    else if (
      (userChoice === 'rock' && botChoice === 'scissors') ||
      (userChoice === 'paper' && botChoice === 'rock') ||
      (userChoice === 'scissors' && botChoice === 'paper')
    ) {
      result = 'You win! Got me there. 🎉';
    } else {
      result = 'I win! Better luck next round. 😈';
    }
    
    await mixedCard(sock, m.from, {
      text: fill(TEXT.rockPaperScissorsChose, { emojis: (emojis[userChoice]), emojis2: (emojis[botChoice]), result }),
      footer: TEXT.footerNexoraRockPaperScissors
    }, [
      { kind: 'action', label: TEXT.labelRock,     cmd: `${p}rps rock` },
      { kind: 'action', label: TEXT.labelPaper,    cmd: `${p}rps paper` },
      { kind: 'action', label: TEXT.labelScissors,  cmd: `${p}rps scissors` }
    ], { quoted: m });
  }
};
