/**
 * @file src/plugins/economy/heist.js
 * .heist — group co-op bank job. One player starts a job, the crew joins
 * within 90s (max 6), then the vault cracks — or you all eat loss and jail.
 * More crew = better odds. The group-call energy of Nexora's economy.
 */

import { resolveDisplayIdentity, resolveManyIdentities, mentionChip } from '../../lib/identity.js';
import { db } from '../../database/db.js';
import { withUserLock } from '../../economy/leveling.js';
import { commitAction } from '../../economy/actions.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Co-op heist! {entryFee} coins entry. Start with .heist, crew joins within 90s. More crew, better odds.",
  theDoorsJustClosed: "The doors just closed — the job is being resolved!",
  titleHeist: "HEIST",
  youAlreadyCrewJob: "You're already in the crew. Job starts in *{left}s*.",
  crewFullMaxcrewMaxcrew: "Crew is full ({maxCrew}/{maxCrew}). Good luck in there!",
  youJailCrewDoesn: "🚔 You're in jail — the crew doesn't hire snitches with records.",
  entryFeeEntryfeeCoins: "Entry fee is {entryFee} coins and you're broke.",
  noJobProgressStart: "No job in progress. Start one with *.heist start*.",
  youJailPlanBetter: "🚔 You're in jail. Plan better next time.",
  youNeedEntryfeeCoins: "You need {entryFee} coins to bankroll a job.",
  heistErrorError: "Heist error: {error}",
  titleHeistSuccessful: "🏦 HEIST SUCCESSFUL!",
  footerTheVaultCrackedValue: "The vault cracked. {value}% odds with a crew of {count}.",
  labelStartNewJob: "Start a new job",
  labelLeaderboard: "Leaderboard",
  heistSuccessfulCrewCount: "🏦 *HEIST SUCCESSFUL!* The crew of {count} split {vault} coins.\n{lines}",
  theHeistFailedAlarm: "🚨 *THE HEIST FAILED!* Alarm tripped — everyone's cut of {entryFee} coins is gone with the wind.{lines}",
  valueJoinedCountMaxcrew: "🎭 *{value}* joined the *{count}/{maxCrew}* crew! Job starts in *{left}s* — type *{prefix}heist join*!",
  aHeistBeingPlanned: "🏦 *A HEIST IS BEING PLANNED!*\n\n*{value}* is putting a crew together.\n💰 Entry: {entryFee} coins\n⏳ Doors close in *90 seconds*\n\nType *{prefix}heist join* to get a cut! Crew odds: {value2}%+",
  headerCrew: "Crew",
  headerCut: "Cut",
  shareNowValue: "+{share} (now {value})",
};

const ENTRY_FEE = 200;
/** `@number` chip for a crew member; the jid is in `mentions`, so WA links it. */
const crewChip = (jid) => `@${String(jid).split('@')[0].split(':')[0]}`;
const JOIN_WINDOW_MS = 90 * 1000;
const MAX_CREW = 6;

// in-memory job state per chat (module scope — dies with the process, fine)
const jobs = new Map();

function getJob(chatId) {
  const job = jobs.get(chatId);
  if (!job) return null;
  if (Date.now() - job.startedAt > JOIN_WINDOW_MS + 5000) {
    jobs.delete(chatId); // stale session — window closed long ago
    return null;
  }
  return job;
}

async function resolveHeist(sock, m, job) {
  const crew = job.crew;
  const successChance = Math.min(0.9, 0.35 + (crew.length - 1) * 0.11);
  const success = Math.random() < successChance;
  jobs.delete(job.chatId);

  if (success) {
    // vault: entry fees x3 + a random vault bonus, split evenly
    const vault = crew.length * ENTRY_FEE * 3 + Math.floor(Math.random() * 1500);
    const share = Math.floor(vault / crew.length);
    const crewIds = await resolveManyIdentities(sock, crew, job.chatId);
    const crewChip = jid => { const id = crewIds.get(jid); return id?.number ? '@' + id.number : (id?.label || '@member'); };
    const rows = [];
    for (const jid of crew) {
      const u = db.getUser(jid);
      const { result, lines } = commitAction(jid, {
        coinsDelta: share, // net + (share - entry) since fee was already paid
        xp: 30,
        stats: { heists: (u.stats?.heists ?? 0) + 1, heistWins: (u.stats?.heistWins ?? 0) + 1 },
        quest: 'heistWins',
      });
      rows.push([crewChip(jid), fill(TEXT.shareNowValue, { share: (share.toLocaleString()), value: ((result.after.coins ?? 0).toLocaleString()) })]);
      for (const line of lines) {
        await sock.sendMessage(job.chatId, { text: `${line}\n${crewChip(jid)}`, mentions: [crewIds.get(jid)?.phoneJid || jid] }).catch(() => {});
      }
    }
    try {
      await richTableCard(sock, job.chatId, {
        title: TEXT.titleHeistSuccessful,
        headers: [TEXT.headerCrew, TEXT.headerCut],
        rows,
        footer: fill(TEXT.footerTheVaultCrackedValue, { value: (Math.round(successChance * 100)), count: (crew.length) }),
        buttons: [
          { label: TEXT.labelStartNewJob, cmd: '.heist' },
          { label: TEXT.labelLeaderboard, cmd: '.top' },
        ],
      }, { mentions: crew });
    } catch (_) {
      await sock.sendMessage(job.chatId, {
        text: fill(TEXT.heistSuccessfulCrewCount, { count: (crew.length), vault: (vault.toLocaleString()), lines: (crew.map(j => `${crewChip(j)} +${share.toLocaleString()}`).join('\n')) }),
        mentions: crew,
      }).catch(() => {});
    }
  } else {
    // fail: entries lost; 40% chance each member gets jailed 3 min
    const busted = [];
    for (const jid of crew) {
      const u = db.getUser(jid);
      const jail = Math.random() < 0.4 ? Date.now() + 3 * 60000 : 0;
      const stats = { heists: (u.stats?.heists ?? 0) + 1 };
      commitAction(jid, { coinsDelta: 0, stats, extra: jail ? { jailUntil: jail } : {} });
      if (jail) busted.push(jid);
    }
    await sock.sendMessage(job.chatId, {
      text: fill(TEXT.theHeistFailedAlarm, { entryFee: (ENTRY_FEE), lines: ((busted.length ? `\n🚔 Busted & jailed: ${busted.map(j => crewChip(j)).join(', ')}` : '\n💨 Everyone escaped the cops... this time.')) }),
      mentions: busted,
    }).catch(() => {});
  }
}

export default {
  name: 'heist',
  aliases: ['bankheist'],
  category: 'economy',
  description: fill(TEXT.description, { entryFee: (ENTRY_FEE) }),
  cooldown: 4000,
  groupOnly: true,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    await withReactionStatus(m, async () => {
      try {
        await withUserLock(m.sender, async () => {
          const u = db.getUser(m.sender);
          const now = Date.now();
          const sub = String(m.args?.[0] ?? '').toLowerCase();

          const existing = getJob(m.from);

          if (existing && existing.state === 'open') {
            if (Date.now() - existing.startedAt >= JOIN_WINDOW_MS) {
              return await m.reply.warn(TEXT.theDoorsJustClosed, TEXT.titleHeist);
            }
            if (existing.crew.includes(m.sender)) {
              const left = Math.ceil((JOIN_WINDOW_MS - (now - existing.startedAt)) / 1000);
              return await m.reply.warn(fill(TEXT.youAlreadyCrewJob, { left }), TEXT.titleHeist);
            }
            if (existing.crew.length >= MAX_CREW) {
              return await m.reply.warn(fill(TEXT.crewFullMaxcrewMaxcrew, { maxCrew: (MAX_CREW) }), TEXT.titleHeist);
            }
            if (u.jailUntil && now < u.jailUntil) {
              return await m.reply.warn(TEXT.youJailCrewDoesn, TEXT.titleHeist);
            }
            if ((u.coins ?? 0) < ENTRY_FEE) {
              return await m.reply.warn(fill(TEXT.entryFeeEntryfeeCoins, { entryFee: (ENTRY_FEE) }), TEXT.titleHeist);
            }
            existing.crew.push(m.sender);
            db.setUser(m.sender, { coins: (u.coins ?? 0) - ENTRY_FEE });
            const left = Math.ceil((JOIN_WINDOW_MS - (now - existing.startedAt)) / 1000);
            await sock.sendMessage(m.from, {
              text: fill(TEXT.valueJoinedCountMaxcrew, { value: ((await mentionChip(sock, m.sender, m.from)).label), count: (existing.crew.length), maxCrew: (MAX_CREW), left, prefix: (p) }),
              mentions: [m.sender],
            }, { quoted: m }).catch(() => {});
            return;
          }

          if (sub === 'join') {
            return await m.reply.warn(TEXT.noJobProgressStart, TEXT.titleHeist);
          }
          if (u.jailUntil && now < u.jailUntil) {
            return await m.reply.warn(TEXT.youJailPlanBetter, TEXT.titleHeist);
          }
          if ((u.coins ?? 0) < ENTRY_FEE) {
            return await m.reply.warn(fill(TEXT.youNeedEntryfeeCoins, { entryFee: (ENTRY_FEE) }), TEXT.titleHeist);
          }

          const job = {
            chatId: m.from,
            creator: m.sender,
            crew: [m.sender],
            startedAt: now,
            state: 'open',
          };
          jobs.set(m.from, job);
          db.setUser(m.sender, { coins: (u.coins ?? 0) - ENTRY_FEE });

          await sock.sendMessage(m.from, {
            text:
              fill(TEXT.aHeistBeingPlanned, { value: ((await mentionChip(sock, m.sender, m.from)).label), entryFee: (ENTRY_FEE), prefix: (p), value2: (crewChance(2)) }),
            mentions: [m.sender],
          }, { quoted: m }).catch(() => {});

          // resolve the job when the window closes
          setTimeout(async () => {
            const live = jobs.get(m.from);
            if (live === job && live.state === 'open') {
              live.state = 'resolving';
              try {
                await resolveHeist(sock, m, live);
              } catch (e) {
                console.warn('[heist] resolve failed:', e.message);
                jobs.delete(m.from);
              }
            }
          }, JOIN_WINDOW_MS);
        });
      } catch (e) {
        if (String(e?.message).includes('transaction')) return await m.reply.warn(String(e.message), TEXT.titleHeist);
        await m.reply.error(fill(TEXT.heistErrorError, { error: (e.message) }));
      }
    });
  },
};

const crewChance = (n) => Math.round(Math.min(0.9, 0.35 + (n - 1) * 0.11) * 100);
