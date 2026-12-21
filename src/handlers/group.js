import { greetingManager } from '../greetings/greetingManager.js';
import { db } from '../database/db.js';
import { getLinkedBotPhones } from '../core/sessionManager.js';
import { isBotName } from '../lib/guard.js';
import { mixedCard } from '../lib/interactiveKit.js';
import capabilities from '../core/capabilities.js';
import { mentionLabel, resolveMentionJid } from '../lib/text.js';
import brand from '../../config/brand.js';
import { config } from '../../config/index.js';
import { fill } from '../../config/strings.js';

// Edit text here
const TEXT = {
  everyone: 'everyone',
  botIntro: "✦ *I am in.*\n\nHey *{group}* — {botName} just landed in this group.\n\nHere is the 10-second tour:\n• `{prefix}menu` — every command, swipeable\n• `{prefix}groupsettings` — Protection Hub and group config\n• `{prefix}remind 30m <text>` — reminders that survive restarts\n\n_Group admins can tune everything with `{prefix}groupsettings`._",
  menuButton: '📖 Menu',
  protectionHub: '🛡️ Protection Hub',
  antibotRemoved: '🤖 {user} was turned away at the door — bot account detected (name: {verifiedName}).',
  antiforeignRemoved: '🌍 @{number} was removed — this group only allows numbers from: {countryCodes}',
};

// Routes group participant events: bot intro card, antibot/antiforeign
// join gates, then greetingManager for joins/leaves/promotions.
export async function handleGroupParticipantsUpdate(update, sock) {
  try {
    const { id: groupJid, participants, action } = update;
    if (!groupJid || !participants?.length) return;

    // Participant entries can be objects ({ jid, lid }) — normalize.
    const normaliseP = (p) => typeof p === 'string'
      ? p
      : (p?.jid || p?.id || p?.lid || null);

    if (action === 'add') {
      for (const rawP of participants) {
        const participant = normaliseP(rawP);
        if (!participant) continue;

        // Bot added: one-time intro, only for our own number(s).
        const pNum = participant.split('@')[0].split(':')[0];
        const botSelf = sock.user?.id?.split('@')[0]?.split(':')[0];
        const isBotSelf = pNum === botSelf
          || getLinkedBotPhones().some((x) => String(x).split('@')[0].split(':')[0] === pNum);
        if (isBotSelf && action === 'add') {
          try {
            let meta = null;
            try { meta = await sock.groupMetadata(groupJid); } catch (_) { /* non-fatal */ }
            const prefix = config.prefix?.[0] || '.';
            const intro = fill(TEXT.botIntro, {
              group: meta?.subject || TEXT.everyone,
              botName: brand.display?.name || brand.name,
              prefix,
            });
            try {
              if (capabilities.richResponse) {
                await mixedCard(sock, groupJid, { text: intro, footer: brand.name }, [
                  { kind: 'action', label: TEXT.menuButton, cmd: `${prefix}menu` },
                  { kind: 'action', label: TEXT.protectionHub, cmd: `${prefix}groupsettings` },
                ]);
              } else {
                await sock.sendMessage(groupJid, { text: intro });
              }
            } catch (_) {
              await sock.sendMessage(groupJid, { text: intro }).catch(() => {});
            }
          } catch (err) {
            console.warn('[GROUP] bot intro card failed:', err.message || err);
          }
          continue; // no greeting/anti gates for our own join
        }

        // Anti-bot join gate, then anti-foreign country-code gate.
        const antibot = db.getGroup(groupJid).antibot;
        if (antibot?.on) {
          const whitelist = Array.isArray(antibot.whitelist) ? antibot.whitelist : [];
          const pNum      = participant.split('@')[0].split(':')[0]; // strip :N device suffix
          const botSelf   = sock.user?.id?.split('@')[0]?.split(':')[0];
          const isBotSelf = pNum === botSelf
            || getLinkedBotPhones().some((x) => String(x).split('@')[0].split(':')[0] === pNum);
          if (!isBotSelf && !whitelist.includes(participant)) {
            try {
              const [info] = await sock.onWhatsApp(participant);
              const vName  = info?.verifiedName || info?.verifiedBizName || '';
              if (vName && isBotName(vName)) {
                const mentionJid = await resolveMentionJid(sock, participant, groupJid);
                await sock.sendMessage(groupJid, {
                  text: fill(TEXT.antibotRemoved, { user: mentionLabel(mentionJid), verifiedName: vName }),
                  mentions: [mentionJid],
                }).catch(() => {});
                await sock.groupParticipantsUpdate(groupJid, [participant], 'remove');
                continue;
              }
            } catch (_) { /* onWhatsApp lookup failed — allow, behavior scoring still watches */ }
          }
        }

        const foreign = db.getGroup(groupJid).antiforeign;
        if (foreign?.on && Array.isArray(foreign.allow) && participant.endsWith('@s.whatsapp.net')) {
          const num = participant.split('@')[0].split(':')[0]; // strip :N device suffix
          const linked = getLinkedBotPhones().map((x) => String(x).split('@')[0].split(':')[0]);
          const isBot = sock.user?.id?.split('@')[0]?.split(':')[0] === num || linked.includes(num);
          const allowed = foreign.allow.some((cc) => num.startsWith(String(cc)));
          if (!isBot && !allowed) {
            try {
              await sock.sendMessage(groupJid, {
                text: fill(TEXT.antiforeignRemoved, { number: num, countryCodes: foreign.allow.join(', ') }),
                mentions: [participant],
              }).catch(() => {});
              await sock.groupParticipantsUpdate(groupJid, [participant], 'remove');
              continue; // no welcome for the removed number
            } catch (_) { /* fall through to greeting if the kick failed */ }
          }
        }

        await greetingManager.handleJoin(sock, groupJid, participant);
      }
    } else if (action === 'remove') {
      for (const rawP of participants) {
        const participant = normaliseP(rawP);
        if (!participant) continue;
        await greetingManager.handleLeave(sock, groupJid, participant);
      }
    } else if (action === 'promote') {
      await greetingManager.handlePromotion(sock, groupJid, participants.map(normaliseP).filter(Boolean));
    } else if (action === 'demote') {
      await greetingManager.handleDemotion(sock, groupJid, participants.map(normaliseP).filter(Boolean));
    }
  } catch (err) {
    console.error('[GROUP] Error in handleGroupParticipantsUpdate:', err.message || err);
  }
}

export default handleGroupParticipantsUpdate;
