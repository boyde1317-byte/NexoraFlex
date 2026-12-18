// Edit text here
const TEXT = {
  description: "Unban this group so it can use the bot again (owner only, group only).",
  groupNotBanned: "This group is not banned.",
  doneGroupCanUse: "Done! This group can use the bot again.",
};

export default {
  name: 'unbanchat',
  aliases: ['ubnc'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true, groupOnly: true },
  cooldown: 2000,
  execute: async ({ m, db }) => {
    const group = db.getGroup(m.from);
    if (!group.isBanned) return await m.reply.warn(TEXT.groupNotBanned);
    db.setGroup(m.from, { isBanned: false });
    return await m.reply.success(TEXT.doneGroupCanUse);
  },
};
