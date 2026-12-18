/**
 * @file src/plugins/economy/duel.js
 * .duel — PvP coin wagers with a challenge/accept flow and W/L records.
 */

import { resolveDisplayIdentity, resolveManyIdentities, mentionChip } from '../../lib/identity.js';
import { db } from '../../database/db.js';
import { createChallenge, getPendingChallenge, declineChallenge, resolveDuel } from '../../economy/duel.js';
import { getDisplayName } from '../../lib/displayName.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Wager coins against a friend. Usage: .duel @user <amount> | .duel accept | .duel decline | .duel stats",
  yourDuelRecordWins: "⚔️ *Your duel record*\n\nWins: *{w}* · Losses: *{l}*{value}\n\n{value2}",
  titleNexoraDuels: "NEXORA • Duels",
  challengeDeclinedDignityIntact: "🤝 Challenge declined. Dignity intact.",
  duelSettledPotAmount: "⚔️ *DUEL SETTLED* ⚔️\n\n🪙 Pot: *{amount} coins*\n\n👑 *{winnerName}* takes it all!\n_Better luck next time, {loserName}._\n\n🏅 Winner record: *{winnerRecord}*\n\n_Type {value} to run it back._",
  mentionSomeoneDuelPrefix: "Mention someone to duel!\n\n`{prefix}duel @user 100` — challenge them\n`{prefix}duel accept` — accept\n`{prefix}duel decline` — decline\n`{prefix}duel stats` — your record",
  youCanCoverOwn: "You can't cover your own bet — you have {value} coins.",
  aDuelDeclaredChallengername: "⚔️ *A DUEL IS DECLARED!* ⚔️\n\n*{challengerName}* challenges {label} to a coin duel!\n🪙 Stakes: *{amount} coins* each\n\n{label}, the floor is yours —\n✅ `{prefix}duel accept` — take the bet\n🏃 `{prefix}duel decline` — keep your coins\n\n_Opens 10 minutes. Winner takes the whole pot._",
};

export default {
  name: 'duel',
  category: 'economy',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const sub = (args[0] || '').toLowerCase();

    await withReactionStatus(m, async () => {
      if (sub === 'stats' || sub === 'record') {
        const u = db.getUser(m.sender);
        const w = u.duelWins ?? 0, l = u.duelLosses ?? 0;
        const total = w + l;
        const pct = total > 0 ? Math.round((w / total) * 100) : 0;
        return await m.reply.info(
          fill(TEXT.yourDuelRecordWins, { w, l, value: (total > 0 ? ` · Win rate: *${pct}%*` : ''), value2: ((total === 0 ? `_No duels yet — challenge someone with \`${p}duel @user <amount>\`_` : '_Sharpen those reflexes._')) }),
          TEXT.titleNexoraDuels);
      }

      if (sub === 'decline' || sub === 'reject') {
        try {
          declineChallenge(m.from, m.sender);
          return await m.reply.success(TEXT.challengeDeclinedDignityIntact);
        } catch (err) {
          return await m.reply.warn(err.message);
        }
      }

      if (sub === 'accept' || sub === 'a') {
        // If they replied to the challenger, use that; else any open
        // challenge against them in this chat.
        const challengerJid = m.mentionedJid?.[0] || m.quoted?.sender;
        try {
          const verdict = await resolveDuel(m.from, challengerJid ?? '', m.sender);
          const winnerId = await resolveDisplayIdentity(sock, verdict.winnerJid, m.isGroup ? m.from : null);
          const loserId = await resolveDisplayIdentity(sock, verdict.loserJid, m.isGroup ? m.from : null);
          const winnerName = winnerId.pushName || winnerId.label;
          const loserName = loserId.pushName || loserId.label;
          const winNum = winnerId.number || winnerId.username || '';
          return await m.reply.success(
            fill(TEXT.duelSettledPotAmount, { amount: (verdict.amount.toLocaleString()), winnerName, loserName, winnerRecord: (verdict.winnerRecord), value: (winNum ? `\`${p}duel @${winNum} ${verdict.amount}\`` : `\`${p}duel\``) }));
        } catch (err) {
          if (!err.friendly) throw err;
          return await m.reply.warn(err.message);
        }
      }

      const target = m.mentionedJid?.[0] || m.quoted?.sender;
      const amount = Math.floor(Number.parseInt(args.find(a => /^\d+$/.test(a)) ?? '', 10));

      if (!target) {
        return await m.reply.error(
          fill(TEXT.mentionSomeoneDuelPrefix, { prefix: (p) }),
          TEXT.titleNexoraDuels);
      }

      try {
        const u = db.getUser(m.sender);
        if ((u.coins ?? 0) < amount) {
          const err = new Error(fill(TEXT.youCanCoverOwn, { value: ((u.coins ?? 0).toLocaleString()) }));
          err.friendly = true;
          throw err;
        }
        createChallenge(m.from, m.sender, target, amount);
        const challengerName = m.pushName || 'Challenger';
        const targetChip = await mentionChip(sock, target, m.from);
        const targetNum = targetChip.label.slice(1);
        await sock.sendMessage(m.from, {
          text:
            fill(TEXT.aDuelDeclaredChallengername, { challengerName, label: (targetChip.label), amount: (amount.toLocaleString()), prefix: (p) }),
          mentions: [targetChip.mentionJid],
        }, { quoted: m });
      } catch (err) {
        if (!err.friendly) throw err;
        await m.reply.warn(err.message);
      }
    });
  },
};
