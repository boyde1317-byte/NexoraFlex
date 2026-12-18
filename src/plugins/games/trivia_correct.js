/**
 * trivia_correct.js — Internal callback handler for trivia correct answers.
 * Loaded by the plugin loader as a hidden command (category: null).
 * Invoked by button tap from trivia.js.
 */
import { grantXp } from '../../economy/leveling.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Internal — trivia correct answer callback",
  correctAnswerAnswerReward: "✅ *CORRECT!*\n\nAnswer: *{answer}*\n\nReward:\n🪙 +{rewardCoins} coins ({coins} total)\n✨ +{rewardXp} XP\n\nType `.trivia` for another question!",
};

const REWARD_COINS = 50;
const REWARD_XP    = 25;

export default {
  name: 'trivia_correct',
  category: null,
  description: TEXT.description,
  cooldown: 0,
  execute: async ({ m, args, db }) => {
    const expectedSender = args[1];
    if (expectedSender !== m.sender) {
      return;
    }

    const answer = Buffer.from(args[0], 'base64').toString('utf-8');
    const userData = db.getUser(m.sender);
    const coins = (userData.coins ?? 0) + REWARD_COINS;

    grantXp(db, m.sender, { xp: REWARD_XP, coins: REWARD_COINS });

    await m.reply.success(
      fill(TEXT.correctAnswerAnswerReward, { answer, rewardCoins: (REWARD_COINS), coins: (coins.toLocaleString()), rewardXp: (REWARD_XP) })
    );
  }
};
