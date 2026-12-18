/**
 * rob2.js — .rob2 @user — rob another user's coins.
 *
 * Ported from LUNA MD plugins/rpg-merampok.js (command rob). Named rob2
 * because NEXORA MD already ships .rob (src/plugins/economy/rob.js) with
 * Differences from the LUNA original:
 *   - global.db.data.users -> ctx db.getUser(jid) for both sides; money
 *     m.mentionedJid as fallback, per house convention in rob.js).
 *   - Throws in the original became plain warning replies (the NEXORA
 *     dispatcher would otherwise answer with a raw error).
 */
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Rob a tagged user for coins. Cooldown: 1 hour.",
  tagPersonWantRob: "Tag the person you want to rob.",
  youCannotRobYourself: "You cannot rob yourself.",
  thatUserNotDatabase: "That user is not in the database yet.",
  youAlreadyRobbedSomeone: "You already robbed someone and successfully hid — wait {value} to rob again.",
  thePersonTaggedDoes: "The person you tagged does not have any coins.\nDo you not feel sorry for them?",
  successfullyRobbedThemGot: "Successfully robbed them — you got {stolen} coins.",
};

const COOLDOWN_MS = 3600000; // 1 hour
const MIN_TARGET_COINS = 100;

export default {
  name: 'rob2',
  aliases: [],
  category: 'economy',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { groupOnly: true },
  execute: async ({ m, db }) => {
    const who = m.msg?.contextInfo?.mentionedJid?.[0] || m.mentionedJid?.[0];
    if (!who) return await m.reply.warn(TEXT.tagPersonWantRob);
    if (who === m.sender) return await m.reply.warn(TEXT.youCannotRobYourself);

    const users = db.data?.users ?? {};
    if (!users[who]) return await m.reply.warn(TEXT.thatUserNotDatabase);
    const target = db.getUser(who);
    const user = db.getUser(m.sender);

    const now = Date.now();
    if (now - (user.lastrampok ?? 0) < COOLDOWN_MS) {
      return await m.reply(fill(TEXT.youAlreadyRobbedSomeone, { value: (clockString(COOLDOWN_MS - (now - (user.lastrampok ?? 0)))) }));
    }
    if ((target.coins ?? 0) < MIN_TARGET_COINS) {
      return await m.reply(TEXT.thePersonTaggedDoes);
    }

    const haul = Math.floor(Math.random() * 1000);
    const stolen = Math.min(haul, target.coins ?? 0);
    target.coins -= stolen;
    user.coins = (user.coins ?? 0) + stolen;
    user.lastrampok = now;
    db.save();

    await m.reply(fill(TEXT.successfullyRobbedThemGot, { stolen }));
  },
};

function clockString(ms) {
  const d = isNaN(ms) ? '--' : Math.floor(ms / 86400000);
  const h = isNaN(ms) ? '--' : Math.floor(ms / 3600000) % 24;
  const min = isNaN(ms) ? '--' : Math.floor(ms / 60000) % 60;
  const s = isNaN(ms) ? '--' : Math.floor(ms / 1000) % 60;
  return ['\n' + d, ' *Day*\n ', h, ' *Hour*\n ', min, ' *Minute*\n ', s, ' *Second* '].map((v) => v.toString().padStart(2, 0)).join('');
}
