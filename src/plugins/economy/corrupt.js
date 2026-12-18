/**
 * corrupt.js — .corrupt / .corruption / .embezzle — embezzle public funds.
 *
 * Ported from LUNA MD plugins/rpg-bansos.js. Weekly gamble: win a payout,
 * Differences from the LUNA original:
 *   - global.db.data.users[m.sender] -> ctx db.getUser(m.sender); money
 *     the live getUser object; db.save() persists the mutation.
 */
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Embezzle public funds. Weekly — win big, or get caught and pay a fine.",
  youHaveAlreadyCommitted: "You have already committed financial corruption!\nWait for:\n{time}\nSo you do not get caught by the Anti-Corruption Unit.",
  youGotCaughtAfter: "You got caught after you embezzled public funds,\nand you must pay a fine of *{fine} coins* to be freed from prison.",
  youSuccessfullyEmbezzledPublic: "You successfully embezzled public funds!\nYou got *{reward} coins*.",
  youDidNotManage: "You did not manage to commit corruption,\nbut you did not go to prison because you *bribed certain parties*.",
  error: "Error",
};

const FINE_COINS = 5000;
const REWARD_COINS = 2000;

export default {
  name: 'corrupt',
  aliases: ['corruption', 'embezzle'],
  category: 'economy',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { groupOnly: true },
  execute: async ({ m, db }) => {
    try {
      const user = db.getUser(m.sender);
      const rollYou = Math.floor(Math.random() * 101);
      const rollThem = Math.floor(Math.random() * 81);

      const now = Date.now();
      const cooldown = 604800000; // 7 days
      const diff = now - (user.lastbansos ?? 0);

      if (diff < cooldown) {
        return await m.reply(
          fill(TEXT.youHaveAlreadyCommitted, { time: (clockString(cooldown - diff)) })
        );
      }

      if (rollYou > rollThem) {
        user.coins = Math.max(0, (user.coins ?? 0) - FINE_COINS);
        user.lastbansos = now;
        db.save();
        await m.reply(fill(TEXT.youGotCaughtAfter, { fine: (FINE_COINS.toLocaleString()) }));
      } else if (rollYou < rollThem) {
        user.coins = (user.coins ?? 0) + REWARD_COINS;
        user.lastbansos = now;
        db.save();
        await m.reply(fill(TEXT.youSuccessfullyEmbezzledPublic, { reward: (REWARD_COINS.toLocaleString()) }));
      } else {
        user.lastbansos = now;
        db.save();
        await m.reply(TEXT.youDidNotManage);
      }
    } catch (e) {
      console.error('[corrupt]', e);
      await m.reply(TEXT.error);
    }
  },
};

function clockString(ms) {
  const d = isNaN(ms) ? '--' : Math.floor(ms / 86400000);
  const h = isNaN(ms) ? '--' : Math.floor(ms / 3600000) % 24;
  const min = isNaN(ms) ? '--' : Math.floor(ms / 60000) % 60;
  const s = isNaN(ms) ? '--' : Math.floor(ms / 1000) % 60;
  return ['\n' + d, ' *Days*\n ', h, ' *Hours*\n ', min, ' *Minutes*\n ', s, ' *Seconds* '].map((v) => v.toString().padStart(2, 0)).join('');
}
