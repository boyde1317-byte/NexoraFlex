import { resolveDisplayIdentity, resolveManyIdentities, mentionChip } from '../../lib/identity.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Checks love compatibility between two names or two mentions. Results are consistent for the same pair.",
  usagePrefixLovePerson: "Usage:\n• `{prefix}love @person1 @person2`\n• `{prefix}love Name1 & Name2`\n• `{prefix}love @someone` (compares with you)",
  titleLoveMeter: "LOVE METER",
  footerNexoraLoveCalc: "NEXORA • Love Calc 💕",
  labelTestAnother: "🔄 Test Another",
  loveMeterNameaNameb: "✦ *LOVE METER* ✦\n\n👤 {nameA}\n💞  &\n👤 {nameB}\n\n{bar}\n\n💯 Compatibility: *{pct}%*\n\n{value}",
  marryAlreadyDestiny: "💍 Marry already! This is destiny!",
  trueLovePerfectMatch: "😍 True love! A perfect match!",
  greatChemistryKeepUp: "💕 Great chemistry — keep it up!",
  prettyGoodGiveChance: "🙂 Pretty good — give it a chance!",
  itCouldWorkEffort: "😬 It could work with effort…",
  toughRoadAheadBut: "😅 Tough road ahead, but not impossible.",
  notLookingGreatOpposites: "💔 Not looking great — opposites rarely attract here.",
};

function stablePercent(a, b) {
  const key = [a, b].sort().join('|');
  let hash = 0;
  for (const ch of key) hash = (Math.imul(31, hash) + ch.charCodeAt(0)) >>> 0;
  return hash % 101;
}

function heartBar(pct, len = 10) {
  const filled = Math.round((pct / 100) * len);
  return '❤️'.repeat(filled) + '🖤'.repeat(len - filled);
}

function verdict(pct) {
  if (pct >= 95) return TEXT.marryAlreadyDestiny;
  if (pct >= 80) return TEXT.trueLovePerfectMatch;
  if (pct >= 65) return TEXT.greatChemistryKeepUp;
  if (pct >= 50) return TEXT.prettyGoodGiveChance;
  if (pct >= 35) return TEXT.itCouldWorkEffort;
  if (pct >= 20) return TEXT.toughRoadAheadBut;
  return TEXT.notLookingGreatOpposites;
}

export default {
  name: 'love',
  aliases: ['lovemeter', 'match'], // 'ship'/'compatibility' reserved for the ship calculator
  category: 'fun',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args, prefix }) => {
    await withReactionStatus(m, async () => {
      const mentions = m.msg?.contextInfo?.mentionedJid ?? [];
      let nameA, nameB;

      const loveIds = await resolveManyIdentities(sock, [...new Set([...mentions, m.sender])], m.from);
      const loveLabel = j => { const id = loveIds.get(j); return id?.number ? '+' + id.number : (id?.label || '?'); };

      if (mentions.length >= 2) {
        nameA = loveLabel(mentions[0]);
        nameB = loveLabel(mentions[1]);
      } else if (mentions.length === 1) {
        nameA = loveLabel(m.sender);
        nameB = loveLabel(mentions[0]);
      } else {
        const raw = args.join(' ');
        const parts = raw.split(/[&+|,]/).map(s => s.trim()).filter(Boolean);
        if (parts.length >= 2) {
          [nameA, nameB] = parts;
        } else if (parts.length === 1) {
          nameA = loveLabel(m.sender);
          nameB = parts[0];
        } else {
          return await m.reply.info(
            fill(TEXT.usagePrefixLovePerson, { prefix }),
            TEXT.titleLoveMeter
          );
        }
      }

      const pct = stablePercent(nameA.toLowerCase(), nameB.toLowerCase());
      const bar = heartBar(pct);

      const text = fill(TEXT.loveMeterNameaNameb, { nameA, nameB, bar, pct, value: (verdict(pct)) });

      await mixedCard(sock, m.from, {
        text,
        footer: TEXT.footerNexoraLoveCalc
      }, [
        { kind: 'action', label: TEXT.labelTestAnother, cmd: `${prefix}love` }
      ], { quoted: m, mentions: [...mentions] });
    });
  }
};
