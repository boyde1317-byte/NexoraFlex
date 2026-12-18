/**
 * @file src/plugins/economy/achievements.js
 * .achievements — the badge gallery. Unlocked count, per-tier rows,
 * locked badges shown greyed with the goal that unlocks them.
 */

import { db } from '../../database/db.js';
import { achievementGallery, ACHIEVEMENTS } from '../../lib/achievements.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Your achievement gallery — badges unlock as you climb, rob, spin and confess.",
  achievementsUnlockedcountTotalFlat: "🏆 *Achievements ({unlockedCount}/{total})*\n\n{flat}",
  achievementsErrorError: "Achievements error: {error}",
  titleAchievementsUnlockedcountTotal: "🏆 ACHIEVEMENTS — {unlockedCount}/{total}",
  footerBadgesUnlockAutomaticallyPrefix: "Badges unlock automatically. {prefix}achievements to check your wall.",
  labelMyRank: "My rank",
  labelProfile: "Profile",
  headerBadge: "Badge",
  headerStatus: "Status",
  unlocked: "✅ Unlocked",
};

const TIER_LABEL = { bronze: '🥉 Bronze', silver: '🥈 Silver', gold: '🥇 Gold' };

export default {
  name: 'achievements',
  aliases: ['badges', 'trophies'],
  category: 'economy',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    await withReactionStatus(m, async () => {
      try {
        const u = db.getUser(m.sender);
        const gallery = achievementGallery(u);

        const rows = [];
        for (const tier of gallery.tiers) {
          rows.push([TIER_LABEL[tier.tier], '']);
          for (const a of tier.items) {
            rows.push([
              a.unlocked ? `${a.emoji} ${a.name}` : `🔒 ${a.name}`,
              a.unlocked ? TEXT.unlocked : a.desc,
            ]);
          }
        }

        try {
          await richTableCard(sock, m.from, {
            title: fill(TEXT.titleAchievementsUnlockedcountTotal, { unlockedCount: (gallery.unlockedCount), total: (gallery.total) }),
            headers: [TEXT.headerBadge, TEXT.headerStatus],
            rows,
            footer: fill(TEXT.footerBadgesUnlockAutomaticallyPrefix, { prefix: (p) }),
            buttons: [
              { label: TEXT.labelMyRank, cmd: `${p}rank` },
              { label: TEXT.labelProfile, cmd: `${p}profile` },
            ],
          }, { quoted: m });
        } catch (_) {
          const flat = ACHIEVEMENTS
            .map(a => `${u.achievements?.includes(a.id) ? a.emoji : '🔒'} ${a.name} — ${u.achievements?.includes(a.id) ? '✅' : a.desc}`)
            .join('\n');
          await m.reply(fill(TEXT.achievementsUnlockedcountTotalFlat, { unlockedCount: (gallery.unlockedCount), total: (gallery.total), flat }));
        }
      } catch (e) {
        await m.reply.error(fill(TEXT.achievementsErrorError, { error: (e.message) }));
      }
    });
  },
};
