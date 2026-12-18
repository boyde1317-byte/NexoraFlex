import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Ban a user from using the bot (owner only). Usage: .banuser2 @user",
  whoShouldBeBanned: `Who should be banned? Tag a user or reply to their message.
Usage: .banuser2 @user`,
  canBanYourself: "You can't ban yourself.",
  userAlreadyBanned: "That user is already banned.",
  successUserHasBeen: "Success! {user} has been banned from using NEXORA MD.",
};

export default {
  name: 'banuser2',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, db }) => {
    let who = null;
    if (m.mentioned?.length > 0) who = m.mentioned[0];
    else if (m.quoted?.sender) who = m.quoted.sender;
    else if (!m.isGroup) who = m.sender;

    if (!who) {
      return m.reply(TEXT.whoShouldBeBanned);
    }
    if (who === m.sender) {
      return m.reply(TEXT.canBanYourself);
    }

    const user = db.getUser(who);
    if (user.banned) {
      return m.reply(TEXT.userAlreadyBanned);
    }
    db.setUser(who, { banned: true });
    await m.reply(fill(TEXT.successUserHasBeen, { user: who.split('@')[0] }));
  },
};
