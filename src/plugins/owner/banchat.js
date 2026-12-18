// The dispatcher must read group isBanned for this ban to take effect.
// Edit text here
const TEXT = {
  description: "Ban this group from using the bot (owner only, group only).",
  groupAlreadyBanned: "This group is already banned.",
  doneGroupNowBanned: "Done! This group is now banned from using the bot.",
};

export default {
  name: 'banchat',
  aliases: ['bnc'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true, groupOnly: true },
  cooldown: 2000,
  execute: async ({ m, db }) => {
    const group = db.getGroup(m.from);
    if (group.isBanned) return await m.reply.warn(TEXT.groupAlreadyBanned);
    db.setGroup(m.from, { isBanned: true });
    return await m.reply.success(TEXT.doneGroupNowBanned);
  },
};
