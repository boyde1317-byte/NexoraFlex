import { renderLevelUpCard } from '../../lib/cardEngine.js';
import { rankBadge } from '../../economy/leveling.js';
import { resolveDisplayIdentity } from '../../lib/identity.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { buildFakeEventInviteQuote } from '../../lib/waUtils.js';

// Edit text here
const TEXT = {
  description: 'Render level-up card test. Usage: .testlevelup [level]',
  caption: '✦ *LEVEL UP*\n\n👤 {name}\n🏅 Level {level} · {badge}\n🪙 +{bonus} coins',
};

export default {
  name: 'testlevelup',
  aliases: ['testlvl'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, sock, args }) => {
    const level = Math.max(1, parseInt(args[0]) || 5);
    const id = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null).catch(() => null);
    const name = String(m.pushName || id?.username || id?.label || 'member').replace(/^@/, '');
    let ppUrl = null;
    try { ppUrl = await sock.profilePictureUrl(m.sender, 'image'); } catch {}
    const badge = rankBadge(level);
    const bonus = 50;
    const card = await renderLevelUpCard({ name, avatarUrl: ppUrl, level, rankBadge: badge, coinBonus: bonus });
    await mixedCard(sock, m.from, { text: '\u200b', image: card, footer: 'Λ NEXORA ALPHA' }, [
      { kind: 'action', label: '👤 View Profile', cmd: '.profile' },
      { kind: 'action', label: '🏆 Leaderboard', cmd: '.leaderboard' },
    ], { quoted: m, rawQuoted: buildFakeEventInviteQuote({ title: `✦ LEVEL ${level}`, caption: name }) });
  },
};
