import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Unban a user. Usage: .unbanuser2 @user (or reply to their message). Owner only.",
  usageUnbanuserUserReply: "Usage: `.unbanuser2 @user` — or reply to a user's message",
  userNotBanned: "This user is not banned.",
  successUserHasBeen: "✅ Success! {user} has been unbanned.",
};

export default {
  name: 'unbanuser2',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, db }) => {
    let targetJid = null;
    if (m.mentioned?.length > 0) targetJid = m.mentioned[0];
    else if (m.quoted?.sender) targetJid = m.quoted.sender;

    if (!targetJid) {
      return await m.reply.error(TEXT.usageUnbanuserUserReply);
    }

    const user = db.getUser(targetJid);
    if (!user.banned) return await m.reply.error(TEXT.userNotBanned);

    db.setUser(targetJid, { banned: false, banReason: null });
    return await m.reply(fill(TEXT.successUserHasBeen, { user: targetJid.split('@')[0] }));
  },
};
