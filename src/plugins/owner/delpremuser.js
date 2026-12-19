import { strings } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Remove premium from a user. Usage: .delpremuser <number> (or mention in a group).",
  noUserMentioned: "No user mentioned.",
  userNotFound: "User not found.",
};

export default {
  name: 'delpremuser',
  aliases: [], // NOTE: no 'delprem' alias — owner/addprem.js owns .delprem (it handles both add and del; collision fix, 2026-11-20)
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, args, db }) => {
    const text = args.join(' ').trim();
    if (!text && !m.mentionedJid?.length) return m.reply(TEXT.description);
    let who;
    if (m.isGroup) {
      if (!m.mentionedJid?.length) return m.reply(TEXT.noUserMentioned);
      who = m.mentionedJid[0];
    } else {
      const phoneNumber = text.replace(/[^0-9]/g, '');
      if (!phoneNumber) return m.reply(TEXT.description);
      who = `${phoneNumber}@s.whatsapp.net`;
    }
    // db.getUser() auto-creates a record, so check existence first to
    // keep the original "User not found." behaviour for unknown numbers.
    if (!db.data.users?.[who]) return m.reply(TEXT.userNotFound);
    db.setUser(who, { premium: false, premiumTime: 0 });
    await m.reply(strings.common.success);
  },
};
