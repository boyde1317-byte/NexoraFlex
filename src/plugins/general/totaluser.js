import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Show total users in the database and how many completed onboarding.',
  report: '*USERS*\n\nCurrent database: *{total} users*\nOnboarded: *{onboarded} users*',
};

export default {
  name: 'totaluser',
  aliases: [],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, db }) => {
    const users = db?.data?.users || {};
    const totalreg = Object.keys(users).length;
    const rtotalreg = Object.values(users).filter((user) => user.hasOnboarded === true).length;

    await m.reply(fill(TEXT.report, { total: totalreg, onboarded: rtotalreg }));
  },
};
