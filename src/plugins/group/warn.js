import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { db } from '../../database/db.js';
import { config } from '../../../config/index.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { formatDuration } from '../../lib/utils.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Warn a user. 3 warnings = auto-removal. Usage: .warn @user [reason]',
  usage: 'Usage: `{prefix}warn @user [reason]`\nOr reply to a message with `{prefix}warn [reason]`',
  failed: 'You can\'t warn yourself.',
  failed2: 'You can\'t warn the bot.',
  empty: 'No reason provided',
  title: 'Warning — Removal',
  title2: '🚫 {value} has been removed',
  title3: '▸ Warnings: {threshold}/{threshold}',
  title4: '▸ Reason: {reason}',
  title5: 'Warning',
  title6: '⚠️ {value} reached {userWarns}/{threshold} warnings',
  title7: '▸ Cannot remove — bot is not a group admin',
  title8: '⚠️ @{targetNum} has been warned',
  title9: '▸ Warning {userWarns}/{threshold}',
  title10: '▸ Expires in: {value}',
};

export default {
  name: 'warn',
  aliases: ['warning'],
  category: 'group',
  description: TEXT.description,
  cooldown: 2000,
  permissions: { admin: true, owner: true },
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';

    if (!m.isGroup) {
      return await m.reply.error(strings.permissions.groupOnly);
    }

    // Get target: mentioned user or replied-to user
    let targetJid = null;
    if (m.mentioned && m.mentioned.length > 0) {
      targetJid = m.mentioned[0];
    } else if (m.quoted?.sender) {
      targetJid = m.quoted.sender;
    }

    if (!targetJid) {
      return await m.reply.error(
        fill(TEXT.usage, { prefix: p })
      );
    }

    // Can't warn yourself or the bot
    if (targetJid === m.sender) {
      return await m.reply.error(TEXT.failed);
    }
    if (targetJid === sock.user?.id) {
      return await m.reply.error(TEXT.failed2);
    }

    const reason = args.slice(m.mentioned?.length || 0).join(' ').trim() || TEXT.empty;
    const groupData = db.getGroup(m.from);
    const warnings = groupData.warnings || {};
    const userWarns = (warnings[targetJid] || 0) + 1;

    // Check for warn expiry
    const warnTimes = groupData.warnTimes || {};
    const lastWarn = warnTimes[targetJid] || 0;
    const warnExpiry = config.moderation?.warnExpiryMs || 86400000;

    if (lastWarn && Date.now() - lastWarn > warnExpiry && userWarns > 1) {
      // Previous warnings expired, reset
      warnings[targetJid] = 1;
    } else {
      warnings[targetJid] = userWarns;
    }
    warnTimes[targetJid] = Date.now();

    db.setGroup(m.from, { warnings, warnTimes });

    const targetId = await resolveDisplayIdentity(sock, targetJid, m.from);
    const targetNum = targetId.number || null;
    const threshold = config.moderation?.antilinkWarnThreshold || 3;

    if (userWarns >= threshold) {
      // Try to remove user
      try {
        await sock.groupParticipantsUpdate(m.from, [targetJid], 'remove');
        warnings[targetJid] = 0;
        db.setGroup(m.from, { warnings });
        return await m.reply(
          asciiBuilder.box(TEXT.title, [
            fill(TEXT.title2, { value: targetNum ? '@' + targetNum : targetId.label }),
            fill(TEXT.title3, { threshold }),
            fill(TEXT.title4, { reason }),
          ]),
          { mentions: [targetJid] }
        );
      } catch (_) {
        return await m.reply(
          asciiBuilder.box(TEXT.title5, [
            fill(TEXT.title6, { value: targetNum ? '@' + targetNum : targetId.label, userWarns, threshold }),
            fill(TEXT.title4, { reason }),
            TEXT.title7,
          ]),
          { mentions: [targetJid] }
        );
      }
    }

    return await m.reply(
      asciiBuilder.box(TEXT.title5, [
        fill(TEXT.title8, { targetNum }),
        fill(TEXT.title9, { userWarns, threshold }),
        fill(TEXT.title4, { reason }),
        fill(TEXT.title10, { value: formatDuration(warnExpiry) }),
      ]),
      { mentions: [targetJid] }
    );
  },
};
