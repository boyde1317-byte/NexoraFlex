/**
 * leaderboard.js — Top users by XP / Coins, with pagination.
 *
 */
import { resolveDisplayIdentity } from '../../lib/identity.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { xpToLevel, rankBadge } from '../../economy/leveling.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Shows top users by XP. Use `.lb coins` to rank by coins, `.lb 2` for page 2.",
  noOneHasEarned: "No one has earned {label} yet. The leaderboard is wide open — claim your spot with `{prefix}daily`! ✦",
  titleLeaderboard: "LEADERBOARD",
  titleCoinsLeaderboardPagePage: "🪙 COINS LEADERBOARD — PAGE {page}",
  titleXpLeaderboardPagePage: "✨ XP LEADERBOARD — PAGE {page}",
  headerNumber: "Name",
  headerRank: "Rank",
  pagePageTotalpagesCount: "Page {page}/{totalPages} • {count} users ranked",
  coinsPagePage: "🪙 COINS — PAGE {page}",
  xpPagePage: "✨ XP — PAGE {page}",
  yourRankValueLabel: "— Your rank: #{value}  {label}: {value2}",
  pagePageTotalpagesUse: "Page {page}/{totalPages} • Use `{prefix}lb {mode} <page>` to navigate",
};

const PLACE = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
const PAGE_SIZE = 10;

export default {
  name: 'leaderboard',
  aliases: ['lb', 'top', 'topusers', 'ranking'],
  category: 'economy',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, db, prefix }) => {
    const p = prefix || '.';

    // Parse args: mode (coins/xp) and page number
    let mode = 'xp';
    let page = 1;
    for (const arg of args) {
      const lower = arg.toLowerCase();
      if (lower === 'coins' || lower === 'xp') mode = lower;
      else if (/^\d+$/.test(arg)) page = parseInt(arg, 10);
    }

    const label = mode === 'coins' ? '🪙 Coins' : '✨ XP';

    await withReactionStatus(m, async () => {
      const allUsers = db.data?.users ?? {};
      const entries  = Object.entries(allUsers)
        .map(([jid, data]) => ({
          jid,
          number: jid.split('@')[0].split(':')[0],
          xp:     data.xp    ?? 0,
          coins:  data.coins ?? 0,
          level:  xpToLevel(data.xp ?? 0),
        }))
        .filter(u => u.xp > 0 || u.coins > 0)
        .sort((a, b) => mode === 'coins' ? b.coins - a.coins : b.xp - a.xp);

      if (entries.length === 0) {
        return await m.reply.info(
          fill(TEXT.noOneHasEarned, { label, prefix: (p) }),
          TEXT.titleLeaderboard
        );
      }

      const totalPages = Math.ceil(entries.length / PAGE_SIZE);
      page = Math.max(1, Math.min(page, totalPages));

      const startIdx = (page - 1) * PAGE_SIZE;
      const pageEntries = entries.slice(startIdx, startIdx + PAGE_SIZE);

      const senderId = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null);
      const senderNum = senderId.number || m.sender.split('@')[0].split(':')[0];
      const senderRank = entries.findIndex(e => e.number === senderNum);

      try {
        const names = await Promise.all(pageEntries.map(async u => {
          const id = await resolveDisplayIdentity(sock, u.jid, m.isGroup ? m.from : null).catch(() => null);
          return id?.pushName || id?.username || (id?.number ? '@' + id.number : 'member');
        }));
        const rows = pageEntries.map((u, i) => {
          const globalRank = startIdx + i;
          const badge  = rankBadge(u.level);
          const value  = mode === 'coins'
            ? u.coins.toLocaleString()
            : u.xp.toLocaleString();
          const isSelf = u.number === senderNum ? ' ◀' : '';
          const medal  = globalRank < 3 ? PLACE[globalRank] : `#${globalRank + 1}`;
          return [
            medal,
            names[i],
            `${badge} Lv${u.level}`,
            `${value}${isSelf}`,
          ];
        });

        let footer = fill(TEXT.pagePageTotalpagesCount, { page, totalPages, count: (entries.length) });
        if (senderRank >= 0) {
          const u     = entries[senderRank];
          const value = mode === 'coins'
            ? u.coins.toLocaleString()
            : u.xp.toLocaleString();
          footer += `\nYour rank: #${senderRank + 1} • ${label}: ${value}`;
        }
        footer += `\nUse \`${p}lb ${mode} <page>\` to navigate`;

        return await richTableCard(sock, m.from, {
          title:   mode === 'coins' ? fill(TEXT.titleCoinsLeaderboardPagePage, { page }) : fill(TEXT.titleXpLeaderboardPagePage, { page }),
          headers: ['#', TEXT.headerNumber, TEXT.headerRank, label],
          rows,
          footer,
        }, { quoted: m });
      } catch (err) {
        console.warn('[leaderboard] richTableCard failed, plain-text fallback:', err.message);
      }

      const rows = pageEntries.map((u, i) => {
        const globalRank = startIdx + i;
        const badge  = rankBadge(u.level);
        const value  = mode === 'coins' ? u.coins.toLocaleString() : u.xp.toLocaleString();
        const isSelf = u.number === senderNum ? ' ← you' : '';
        const medal  = globalRank < 3 ? PLACE[globalRank] : `${globalRank + 1}.`;
        return `${medal} ${badge} Lv${u.level}  ${label}: ${value}${isSelf}`;
      });

      if (senderRank >= 0 && (senderRank < startIdx || senderRank >= startIdx + PAGE_SIZE)) {
        const u     = entries[senderRank];
        const value = mode === 'coins' ? u.coins.toLocaleString() : u.xp.toLocaleString();
        rows.push('');
        rows.push(fill(TEXT.yourRankValueLabel, { value: (senderRank + 1), label, value2: (value) }));
      }

      rows.push('');
      rows.push(fill(TEXT.pagePageTotalpagesUse, { page, totalPages, prefix: (p), mode }));

      const title = mode === 'coins' ? fill(TEXT.coinsPagePage, { page }) : fill(TEXT.xpPagePage, { page });
      await m.reply(asciiBuilder.box(title, rows), { contextInfo: buildEnrichedContextInfo() });
    });
  }
};
