/**
 * profile.js — User profile card.
 *
 * Sends profile picture (if available) + richTableCard with stats.
 * Removed follow-up mixedCard to prevent double messages.
 */
import { resolveDisplayIdentity } from '../../lib/identity.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { getLevelProgress, progressBar, rankBadge, streakEmoji } from '../../economy/leveling.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Shows your profile — level, XP, coins, streak and rank. Reply to someone or @ them to view theirs.",
  captionNumberBadgeLevelLevel: "👤 *+{number}*\n{badge}  Level {level}  •  {fire} {streak}-day streak",
  footerValueNexoraProfile: "{value} • NEXORA Profile",
  headerField: "Field",
  headerValue: "Value",
  labelNumber: "Number",
  labelNumber2: "+{number}",
  labelTitle: "Title",
  labelRank: "Rank",
  labelLevel: "Level",
  labelXp: "XP",
  labelProgress: "Progress",
  labelNextLevel: "Next Level",
  labelXptonextlevelXp: "{xpToNextLevel} XP",
  labelCoins: "Coins",
  labelCoins2: "🪙 {coins}",
  labelStreak: "Streak",
  labelFireStreakDayPlural: "{fire} {streak} day{plural}",
  labelLastClaim: "Last Claim",
  yourProfile: "👤 YOUR PROFILE",
  profileNumber: "👤 PROFILE — +{number}",
  labelValueNumber: "📱 *{value}*   : +{number}",
  labelValueTitle: "🏷️  *{value}*    : {title}",
  labelValueBadge: "🏅 *{value}*     : {badge}",
  labelValueLevel: "📊 *{value}*    : {level}",
  labelValueXp: "✨ *{value}*       : {xp}",
  labelValueBar: "📈 *{value}* : {bar}",
  labelValueXptonextlevelXpAway: "   *{value}* : {xpToNextLevel} XP away",
  labelValueCoins: "🪙 *{value}*    : {coins}",
  labelFireValueStreakDay: "{fire} *{value}*  : {streak} day{plural}",
  labelValueLastdaily: "📅 *{value}*: {lastDaily}",
  labelValueActive: "💎 *{value}*  : Active",
  labelValueBanned: "🚫 *{value}*   : Banned",
  labelValueWarnings: "⚠️  *{value}* : {warnings}/3",
};

export default {
  name: 'profile',
  aliases: ['prof', 'me'], // 'rank'/'level' reserved for the rank card
  category: 'economy',
  description: TEXT.description,
  cooldown: 4000,
  execute: async ({ m, sock, db, prefix }) => {
    const p = prefix || '.';
    let targetJid = m.sender;

    if (m.quoted?.sender) {
      targetJid = m.quoted.sender;
    } else if (m.msg?.contextInfo?.mentionedJid?.length) {
      targetJid = m.msg.contextInfo.mentionedJid[0];
    }

    const targetId = await resolveDisplayIdentity(sock, targetJid, m.isGroup ? m.from : null);
    const number = targetId.number || targetId.label;
    const isSelf = targetJid === m.sender;

    await withReactionStatus(m, async () => {
      const d = db.getUser(targetJid);

      const xp       = d.xp     ?? 0;
      const coins    = d.coins  ?? 0;
      const streak   = d.streak ?? 0;
      const progress = getLevelProgress(xp);
      const level    = progress.level;
      const bar      = progressBar(progress.xpIntoLevel, progress.nextLevelXp - progress.currentLevelXp);
      const badge    = rankBadge(level);
      const fire     = streakEmoji(streak);

      const lastDaily = d.lastDaily
        ? new Date(d.lastDaily).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : 'Never';

      let ppUrl = null;
      try { ppUrl = await sock.profilePictureUrl(targetJid, 'image'); } catch (_) {}

      const title = isSelf ? TEXT.yourProfile : fill(TEXT.profileNumber, { number });

      try {
        // Send profile picture first as visual header if available
        if (ppUrl) {
          const res = await fetch(ppUrl, { signal: AbortSignal.timeout(8000) }).catch(() => null);
          if (res?.ok) {
            const buffer = Buffer.from(await res.arrayBuffer());
            await sock.sendMessage(m.from, {
              image:   buffer,
              caption: fill(TEXT.captionNumberBadgeLevelLevel, { number, badge, level, fire, streak }),
            }, { quoted: m });
          }
        }

        const extraRows = [
          d.premium ? ['Status',   '💎 Premium'] : null,
          d.banned  ? ['Status',   '🚫 Banned']  : null,
          d.warnings > 0 ? ['Warnings', `${d.warnings}/3 ⚠️`] : null,
        ].filter(Boolean);

        return await richTableCard(sock, m.from, {
          title,
          headers: [TEXT.headerField, TEXT.headerValue],
          rows: [
            [TEXT.labelNumber,     fill(TEXT.labelNumber2, { number })],
            ...(d.title ? [[TEXT.labelTitle, d.title]] : []),
            [TEXT.labelRank,       badge],
            [TEXT.labelLevel,      String(level)],
            [TEXT.labelXp,         xp.toLocaleString()],
            [TEXT.labelProgress,   bar],
            [TEXT.labelNextLevel, fill(TEXT.labelXptonextlevelXp, { xpToNextLevel: (progress.xpToNextLevel.toLocaleString()) })],
            [TEXT.labelCoins,      fill(TEXT.labelCoins2, { coins: (coins.toLocaleString()) })],
            [TEXT.labelStreak,     fill(TEXT.labelFireStreakDayPlural, { fire, streak, plural: (streak !== 1 ? 's' : '') })],
            [TEXT.labelLastClaim, lastDaily],
            ...extraRows,
          ],
          footer: fill(TEXT.footerValueNexoraProfile, { value: (isSelf ? 'Your stats' : `Stats for +${number}`) }),
        }, { quoted: ppUrl ? undefined : m });
      } catch (err) {
        console.warn('[profile] Tier 1 (richTableCard) failed:', err.message);
      }

      const lines = [
        fill(TEXT.labelValueNumber, { value: (toSmallcaps('Number')), number }),
        ...(d.title ? [fill(TEXT.labelValueTitle, { value: (toSmallcaps('Title')), title: (d.title) })] : []),
        fill(TEXT.labelValueBadge, { value: (toSmallcaps('Rank')), badge }),
        ``,
        fill(TEXT.labelValueLevel, { value: (toSmallcaps('Level')), level }),
        fill(TEXT.labelValueXp, { value: (toSmallcaps('XP')), xp: (xp.toLocaleString()) }),
        fill(TEXT.labelValueBar, { value: (toSmallcaps('Progress')), bar }),
        fill(TEXT.labelValueXptonextlevelXpAway, { value: (toSmallcaps('Next lvl')), xpToNextLevel: (progress.xpToNextLevel.toLocaleString()) }),
        ``,
        fill(TEXT.labelValueCoins, { value: (toSmallcaps('Coins')), coins: (coins.toLocaleString()) }),
        fill(TEXT.labelFireValueStreakDay, { fire, value: (toSmallcaps('Streak')), streak, plural: (streak !== 1 ? 's' : '') }),
        fill(TEXT.labelValueLastdaily, { value: (toSmallcaps('Last Claim')), lastDaily }),
        ``,
        d.premium ? fill(TEXT.labelValueActive, { value: (toSmallcaps('Premium')) }) : null,
        d.banned  ? fill(TEXT.labelValueBanned, { value: (toSmallcaps('Status')) }) : null,
        d.warnings > 0 ? fill(TEXT.labelValueWarnings, { value: (toSmallcaps('Warnings')), warnings: (d.warnings) }) : null,
      ].filter(l => l !== null);

      const text = asciiBuilder.box(title, lines);

      if (ppUrl) {
        const res = await fetch(ppUrl, { signal: AbortSignal.timeout(8000) }).catch(() => null);
        if (res?.ok) {
          const buffer = Buffer.from(await res.arrayBuffer());
          return await sock.sendMessage(m.from, { image: buffer, caption: text }, { quoted: m });
        }
      }

      await m.reply(text, { contextInfo: buildEnrichedContextInfo() });
    });
  }
};
