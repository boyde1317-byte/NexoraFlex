import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { db } from '../../database/db.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Unban a user. Usage: .unban @user",
  usageUnbanUserReply: "Usage: `.unban @user` — or reply to a user's message",
  userNotBanned: "This user is not banned.",
  userUnbanned: "User Unbanned",
  targetNumHasBeen: "✅ {targetNum} has been unbanned",
  accessRestored: "▸ Access restored",
};

export default {
  name: 'unban',
  aliases: ['pardon'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 2000,
  permissions: { owner: true },
  execute: async ({ m, sock }) => {
    let targetJid = null;
    if (m.mentioned?.length > 0) targetJid = m.mentioned[0];
    else if (m.quoted?.sender) targetJid = m.quoted.sender;

    if (!targetJid) return await m.reply.error(TEXT.usageUnbanUserReply);

    const user = db.getUser(targetJid);
    if (!user.banned) return await m.reply.error(TEXT.userNotBanned);

    db.setUser(targetJid, { banned: false, banReason: null });
    const targetId = await resolveDisplayIdentity(sock, targetJid, m.isGroup ? m.from : null);
    const targetNum = targetId.number || targetId.label;
    return await m.reply(asciiBuilder.box(TEXT.userUnbanned, [
      fill(TEXT.targetNumHasBeen, { targetNum: targetNum }),
      TEXT.accessRestored,
    ]), { mentions: [targetJid], contextInfo: buildEnrichedContextInfo() });
  },
};
