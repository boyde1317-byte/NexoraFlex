// Pacing is deliberate: broadcast bursts trigger WhatsApp spam/rate limits.
import { config } from '../../../config/index.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { withChannelPill } from '../../lib/menuContext.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Announce to all groups. Usage: .broadcast <text> | .broadcast count",
  couldNotFetchGroup: "Could not fetch group list: {error}",
  amCountGroupPlural: "I am in *{count}* group{plural}.",
  giveAnnouncementTextBroadcast: "Give me the announcement text: *.broadcast <text>* (or *.broadcast count* for a dry run).",
  announcementTooLongMax: "Announcement too long — max {max} chars (currently {count}).",
  broadcastingCountGroupPlural: "📣 Broadcasting to *{count}* group{plural}…",
  botNameAnnouncementText: `📣 *{botName} Announcement*

{text}`,
  deliveredSentCountGroups: "📣 Delivered to *{sent}/{count}* groups.",
};

const PACE_MS    = 1500;
const MAX_CHARS  = 700;

export default {
  name: 'broadcast',
  aliases: ['bc'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 10000,
  permissions: { owner: true },
  execute: async ({ sock, m, args }) => {
    const sub = (args[0] || '').toLowerCase();

    let groups = {};
    try {
      groups = await sock.groupFetchAllParticipating();
    } catch (err) {
      return await m.reply.error(fill(TEXT.couldNotFetchGroup, { error: err.message }));
    }
    const jids = Object.keys(groups || {});

    if (sub === 'count') {
      return await m.reply.info(fill(TEXT.amCountGroupPlural, { count: jids.length, plural: jids.length !== 1 ? 's' : '' }));
    }

    const text = args.join(' ').trim();
    if (!text) {
      return await m.reply.error(TEXT.giveAnnouncementTextBroadcast);
    }
    if (text.length > MAX_CHARS) {
      return await m.reply.error(fill(TEXT.announcementTooLongMax, { max: MAX_CHARS, count: text.length }));
    }

    await m.reply(fill(TEXT.broadcastingCountGroupPlural, { count: jids.length, plural: jids.length !== 1 ? 's' : '' }));

    // Brand presentation: adReply banner + channel pill, same as replies
    let contextInfo;
    try {
      contextInfo = withChannelPill(await buildEnrichedContextInfo());
    } catch (_) { contextInfo = undefined; }

    let sent = 0;
    for (const jid of jids) {
      try {
        await sock.sendMessage(jid, {
          text: fill(TEXT.botNameAnnouncementText, { botName: config.botName || 'NEXORA', text: text }),
          ...(contextInfo ? { contextInfo } : {}),
        });
        sent++;
      } catch (_) { /* dead group / rate-limited — count, don't retry */ }
      await new Promise(r => setTimeout(r, PACE_MS));
    }

    return await m.reply.success(fill(TEXT.deliveredSentCountGroups, { sent: sent, count: jids.length }));
  },
};
