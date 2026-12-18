/**
 * vibe.js — aura / vibe check.
 *
 */
import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { actionCard } from '../../lib/interactiveKit.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Checks someone's aura and vibe. Stable reading — your aura doesn't change because you asked twice.",
  usagePrefixVibePerson: "Usage: `{prefix}vibe @person` — or send `{prefix}vibe` alone to check yourself.",
  titleNexoraVibeCheck: "NEXORA • Vibe Check",
  you: "You",
  vibeCheck: "✦ *VIBE CHECK* ✦\n\n👤 {who}\n\n{emoji} Aura color: *{name}*\n_({note})_\n\n{bar}\n💠 Aura level: *{pct}%*\n\n📈 Strongest trait: *{trait}*\n\n{verdict}",
  footerNexoraVibeCheck: "NEXORA • Vibe Check 💠",
  labelCheckSomeoneElse: "💠 Check Someone Else",
  untouchableAuraDoNot: "Untouchable aura. Do not text them first — they KNOW.",
  eliteVibesGroupLucky: "Elite vibes. The group is lucky to have you.",
  solidAuraKeepWatering: "Solid aura. Keep watering it.",
  decentVibesOneBad: "Decent vibes, one bad habit away from greatness.",
  auraUnderMaintenanceTouch: "Aura is under maintenance. Touch grass, then retry.",
  theAuraHolidayLeft: "The aura is on holiday. It left no return date.",
  auraSoLowNegatives: "Aura so low it's in the negatives. Legendary in its own way.",
};

const COLORS = [
  { name: 'Neon Gold', emoji: '🟨', note: 'main character energy, zero irony' },
  { name: 'Deep Ocean', emoji: '🟦', note: 'mysterious but everyone trusts you' },
  { name: 'Ember Red', emoji: '🟥', note: 'chaotic, but make it fashion' },
  { name: 'Cosmic Purple', emoji: '🟪', note: 'you know things before they happen' },
  { name: 'Jade Green', emoji: '🟩', note: 'certified good vibes distributor' },
  { name: 'Void Black', emoji: '⬛', note: 'unbothered, moisturized, in your lane' },
  { name: 'Sunset Orange', emoji: '🟧', note: 'the group chat warms up when you enter' },
];

const TRAITS = [
  'typing speed', 'last-seen games', 'meme taste', 'music library',
  'voice note timing', 'streak discipline', 'typing "k"', 'bombs per day',
  'clapback accuracy', 'reaction speed',
];

function stableHash(str) {
  let h = 0;
  for (const ch of str) h = (Math.imul(31, h) + ch.charCodeAt(0)) >>> 0;
  return h;
}

function meter(pct, len = 10) {
  const filled = Math.round((pct / 100) * len);
  return '🟩'.repeat(filled) + '⬜'.repeat(len - filled);
}

function verdict(pct) {
  if (pct >= 90) return TEXT.untouchableAuraDoNot;
  if (pct >= 75) return TEXT.eliteVibesGroupLucky;
  if (pct >= 60) return TEXT.solidAuraKeepWatering;
  if (pct >= 45) return TEXT.decentVibesOneBad;
  if (pct >= 30) return TEXT.auraUnderMaintenanceTouch;
  if (pct >= 15) return TEXT.theAuraHolidayLeft;
  return TEXT.auraSoLowNegatives;
}

export default {
  name: 'vibe',
  aliases: ['aura', 'vibecheck'],
  category: 'fun',
  description: TEXT.description,
  cooldown: 4000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    const mentions = m.msg?.contextInfo?.mentionedJid ?? [];
    const target = mentions[0] || m.quoted?.sender || m.sender;
    const checkingOther = target !== m.sender;

    if (checkingOther && mentions.length === 0 && !m.quoted) {
      return await m.reply.info(
        fill(TEXT.usagePrefixVibePerson, { prefix: (p) }),
        TEXT.titleNexoraVibeCheck
      );
    }

    await withReactionStatus(m, async () => {
      const seed = stableHash(target);
      const pct = seed % 101;
      const color = COLORS[seed % COLORS.length];
      const trait = TRAITS[(seed >>> 5) % TRAITS.length];
      const bar = meter(pct);

      const who = checkingOther
        ? (await mentionChip(sock, target, m.from)).label
        : TEXT.you;

      const text = fill(TEXT.vibeCheck, {
        who, emoji: (color.emoji), name: (color.name), note: (color.note),
        bar, pct, trait, verdict: (verdict(pct)),
      });

      await actionCard(sock, m.from, { text, footer: TEXT.footerNexoraVibeCheck },
        [{ kind: 'action', label: TEXT.labelCheckSomeoneElse, cmd: `${p}vibe` }],
        { quoted: m, mentions: checkingOther ? [target] : [] });

      await m.react(pct >= 60 ? '💠' : '📉');
    });
  }
};
