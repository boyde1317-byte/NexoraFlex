/**
 * trade.js — .trade @user — trade with another user for a shared payout.
 *
 * Ported from LUNA MD plugins/rpg-berdagang.js. Both sides put up capital,
 * Differences from the LUNA original:
 *   - global.db.data.users -> ctx db.getUser(jid) for both sides; money
 *     m.mentionedJid as fallback, per house convention in rob.js).
 */
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Trade with a tagged user. Both put up 500 coins; payouts land after 1h and 2h.",
  tagSomeoneWantTrade: "Tag someone you want to trade with.",
  youHaveAlreadyTraded: "You have already traded, wait {value} more.",
  targetDoesNotHave: "Target does not have capital, minimum {capital} coins.",
  youDoNotHave: "You do not have capital, minimum {capital} coins.",
  pleaseWaitTagTrading: "Please wait...\nYou and {tag} are trading...\nBoth sides put in capital: -{capital} coins.",
  congratulationsLabelTradeResult: "Congratulations! The {label} trade result is out.\n\nYou got +{payout} coins (Total: {coins})\n{tag} got +{payout} coins (Total: {coins2})",
};

const COOLDOWN_MS = 28800000; // 8 hours
const CAPITAL = 500;
const PAYOUT = 1500;

export default {
  name: 'trade',
  aliases: [],
  category: 'economy',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { groupOnly: true },
  execute: async ({ m, sock, db }) => {
    const who = m.msg?.contextInfo?.mentionedJid?.[0] || m.mentionedJid?.[0];
    if (!who) return await m.reply.warn(TEXT.tagSomeoneWantTrade);

    const user = db.getUser(m.sender);
    const partner = db.getUser(who);

    const now = Date.now();
    if (now - (user.lastdagang ?? 0) < COOLDOWN_MS) {
      return await m.reply(fill(TEXT.youHaveAlreadyTraded, { value: (clockString(COOLDOWN_MS - (now - (user.lastdagang ?? 0)))) }));
    }
    if ((partner.coins ?? 0) < CAPITAL) return await m.reply.warn(fill(TEXT.targetDoesNotHave, { capital: CAPITAL }));
    if ((user.coins ?? 0) < CAPITAL) return await m.reply.warn(fill(TEXT.youDoNotHave, { capital: CAPITAL }));

    partner.coins -= CAPITAL;
    user.coins -= CAPITAL;
    partner.lastdagang = now;
    user.lastdagang = now;
    db.save();

    const tag = `@${who.split('@')[0]}`;
    await sock.sendMessage(m.from, {
      text: fill(TEXT.pleaseWaitTagTrading, { tag, capital: CAPITAL }),
      mentions: [who],
    }, { quoted: m });

    const pay = (label) => {
      const u = db.getUser(m.sender);
      const p = db.getUser(who);
      u.coins = (u.coins ?? 0) + PAYOUT;
      p.coins = (p.coins ?? 0) + PAYOUT;
      db.save();
      sock.sendMessage(m.from, {
        text: fill(TEXT.congratulationsLabelTradeResult, { label, payout: PAYOUT, coins: (u.coins), tag, coins2: (p.coins) }),
        mentions: [who],
      }, { quoted: m }).catch(() => {});
    };
    setTimeout(() => pay('first'), 3600000);
    setTimeout(() => pay('second'), 7200000);
  },
};

function clockString(ms) {
  const h = Math.floor(ms / 3600000);
  const min = Math.floor(ms / 60000) % 60;
  const s = Math.floor(ms / 1000) % 60;
  return [h, min, s].map((v) => v.toString().padStart(2, 0)).join(':');
}
