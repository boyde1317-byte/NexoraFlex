import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { db } from '../../database/db.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Ban a user from using the bot. Usage: .ban @user [reason]",
  usageBanUserReason: "Usage: `.ban @user [reason]` — or reply to a message with `.ban [reason]`",
  canBanYourself: "You can't ban yourself.",
  userAlreadyBanned: "This user is already banned.",
  userBanned: "User Banned",
  targetNumHasBeen: "🚫 {targetNum} has been banned",
  reason: "▸ Reason: {reason}",
  noReasonProvided: "No reason provided",
};

export default {
  name: 'ban',
  aliases: ['banuser'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 2000,
  permissions: { owner: true },
  execute: async ({ m, args, sock }) => {
    let targetJid = null;
    if (m.mentioned?.length > 0) targetJid = m.mentioned[0];
    else if (m.quoted?.sender) targetJid = m.quoted.sender;

    if (!targetJid) {
      return await m.reply.error(TEXT.usageBanUserReason);
    }
    if (targetJid === m.sender) return await m.reply.error(TEXT.canBanYourself);

    const reason = args.slice(m.mentioned?.length || 0).join(' ').trim() || TEXT.noReasonProvided;
    const user = db.getUser(targetJid);
    if (user.banned) return await m.reply.error(TEXT.userAlreadyBanned);

    db.setUser(targetJid, { banned: true, banReason: reason });
    const targetId = await resolveDisplayIdentity(sock, targetJid, m.isGroup ? m.from : null);
    const targetNum = targetId.number || targetId.label;
    return await m.reply(asciiBuilder.box(TEXT.userBanned, [
      fill(TEXT.targetNumHasBeen, { targetNum: targetNum }),
      fill(TEXT.reason, { reason: reason }),
    ]), { mentions: [targetJid], contextInfo: buildEnrichedContextInfo() });
  },
};
