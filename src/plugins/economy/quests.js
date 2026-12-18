/**
 * @file src/plugins/economy/quests.js
 * .quests — this week's 3 rotating objectives with progress bars and
 * claimable rewards. Progress is bumped by the hustle/casino plugins
 * themselves; claiming is manual (the dopamine button).
 */

import { db } from '../../database/db.js';
import { withUserLock } from '../../economy/leveling.js';
import { commitAction } from '../../economy/actions.js';
import { weeklyQuests, questState, questProgress, currentWeek, QUEST_REWARD_XP } from '../../economy/quests.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { progressBar } from '../../economy/leveling.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Weekly quests with coin rewards. New set every Monday. Progress auto-tracks from your hustle.",
  alreadyClaimedEmojiDesc: "Already claimed *{emoji} {desc}* this week.",
  titleQuests: "QUESTS",
  notDoneYetEmoji: "Not done yet: *{emoji} {desc}* — {done}/{goal}.",
  questCompleteEmojiDesc: "📋 Quest complete! {emoji} {desc} — 🪙 +{reward}{value}",
  questsErrorError: "Quests error: {error}",
  titleQuestComplete: "📋 QUEST COMPLETE!",
  footerFreshQuestsDropEvery: "Fresh quests drop every Monday.",
  labelViewQuests: "View quests",
  labelWheel: "Wheel",
  titleWeeklyQuestsWeekValue: "📋 WEEKLY QUESTS — Week {value}",
  footerProgressTracksAutomaticallyClaim: "Progress tracks automatically. Claim with .quests <1-3>",
  labelClaim: "Claim 1",
  labelClaim2: "Claim 2",
  labelClaim3: "Claim 3",
  labelQuest: "Quest",
  labelEmojiDesc: "{emoji} {desc}",
  labelReward: "Reward",
  labelRewardQuestrewardxpXp: "🪙 +{reward} • ✨ +{questRewardXp} XP",
  labelBalance: "Balance",
  labelValue: "🪙 {value}",
  headerProgress: "Progress",
};

export default {
  name: 'quests',
  aliases: ['quest', 'weekly', 'challenges'],
  category: 'economy',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    await withReactionStatus(m, async () => {
      try {
        await withUserLock(m.sender, async () => {
          const u = db.getUser(m.sender);
          const state = questState(u);
          const claimIdx = Number(m.args?.[0]);
          const isClaim = Number.isInteger(claimIdx) && claimIdx >= 1 && claimIdx <= 3;
          const quests = weeklyQuests();

          if (isClaim) {
            const q = quests[claimIdx - 1];
            const prog = questProgress(state, q);
            if (state.claimed.includes(q.id)) {
              return await m.reply.warn(fill(TEXT.alreadyClaimedEmojiDesc, { emoji: (q.emoji), desc: (q.desc) }), TEXT.titleQuests);
            }
            if (!prog.complete) {
              return await m.reply.warn(fill(TEXT.notDoneYetEmoji, { emoji: (q.emoji), desc: (q.desc), done: (prog.done), goal: (prog.goal) }), TEXT.titleQuests);
            }
            state.claimed.push(q.id);
            const { result, lines } = commitAction(m.sender, {
              coinsDelta: q.reward,
              xp: QUEST_REWARD_XP,
              extra: { quests: state },
            });
            try {
              await richTableCard(sock, m.from, {
                title: TEXT.titleQuestComplete,
                headers: ['', ''],
                rows: [
                  [TEXT.labelQuest, fill(TEXT.labelEmojiDesc, { emoji: (q.emoji), desc: (q.desc) })],
                  [TEXT.labelReward, fill(TEXT.labelRewardQuestrewardxpXp, { reward: (q.reward.toLocaleString()), questRewardXp: (QUEST_REWARD_XP) })],
                  [TEXT.labelBalance, fill(TEXT.labelValue, { value: ((result.after.coins ?? 0).toLocaleString()) })],
                ],
                footer: lines.length ? lines.join('\n') : TEXT.footerFreshQuestsDropEvery,
                buttons: [
                  { label: TEXT.labelViewQuests, cmd: `${p}quests` },
                  { label: TEXT.labelWheel, cmd: `${p}spin` },
                ],
              }, { quoted: m });
            } catch (_) {
              await m.reply(fill(TEXT.questCompleteEmojiDesc, { emoji: (q.emoji), desc: (q.desc), reward: (q.reward), value: (lines.length ? '\n' + lines.join('\n') : '') }));
            }
            return;
          }

          // persist lazy reset so progress tracking starts fresh for the week
          if (u.quests !== state) db.setUser(m.sender, { quests: state });

          const rows = quests.map((q, i) => {
            const prog = questProgress(state, q);
            const claimed = state.claimed.includes(q.id);
            const status = claimed ? '✅ Claimed' : prog.complete ? `🎁 Ready — ${p}quests ${i + 1} to claim` : progressBar(prog.done, prog.goal);
            return [`${q.emoji} ${q.desc}`, `${status}  (🪙 ${q.reward})`];
          });

          try {
            await richTableCard(sock, m.from, {
              title: fill(TEXT.titleWeeklyQuestsWeekValue, { value: (currentWeek()) }),
              headers: [TEXT.labelQuest, TEXT.headerProgress],
              rows,
              footer: TEXT.footerProgressTracksAutomaticallyClaim,
              buttons: [
                { label: TEXT.labelClaim, cmd: `${p}quests 1` },
                { label: TEXT.labelClaim2, cmd: `${p}quests 2` },
                { label: TEXT.labelClaim3, cmd: `${p}quests 3` },
              ],
            }, { quoted: m });
          } catch (_) {
            await m.reply(quests.map((q, i) => {
              const prog = questProgress(state, q);
              return `${i + 1}. ${q.emoji} ${q.desc} — ${prog.done}/${prog.goal} (🪙 ${q.reward})`;
            }).join('\n'));
          }
        });
      } catch (e) {
        if (String(e?.message).includes('transaction')) return await m.reply.warn(String(e.message), TEXT.titleQuests);
        await m.reply.error(fill(TEXT.questsErrorError, { error: (e.message) }));
      }
    });
  },
};
