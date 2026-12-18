import { getDisplayName } from '../../lib/displayName.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Grant or remove premium. Usage: .addprem <days|permanent> @user | .delprem @user",
  whosePremiumStatusDo: "Whose premium status do you want to change?\n\nExample: `{prefix}addprem 30 @user` (or reply to their message)",
  successNamePremiumStatus: `⚠️ *Success*

*Name:* {name}
Premium status removed on {today}.`,
  premiumInfoNamePremium: `✨ *Premium Info*

*Name:* {name}
Premium status removed on {today}.`,
  howManyDaysExample: "For how many days??\n\nExample: `{prefix}addprem 30 @{user}` or `{prefix}addprem permanent @user`",
  successNamePremiumStatus2: `✅ *Success*

*Name:* {name}
*Premium Status:* Permanent
*Date:* {today}`,
  premiumInfoNamePremium2: `✨ *Premium Info*

*Name:* {name}
*Premium Status:* Permanent
*Date:* {today}`,
  numbersOnlyExamplePrefix: `⚠️ Numbers only!

Example:
{prefix}addprem 30 @{user}`,
  successNameDurationDays: `✅ *Success*

*Name:* {name}
*Duration:* {days} Days
*Starts:* {today}
*Ends:* {ends}`,
  premiumInfoNameDuration: `✨ *Premium Info*

*Name:* {name}
*Duration:* {days} Days
*Starts:* {today}
*Ends:* {ends}`,
};

const DAY_MS = 86400000;

function resolveTarget(m, args) {
  if (m.mentioned?.length) return m.mentioned[0];
  if (m.quoted?.sender) return m.quoted.sender;
  const digits = String(args[1] || '').replace(/[^0-9]/g, '');
  if (digits) return `${digits}@s.whatsapp.net`;
  return null;
}

export default {
  name: 'addprem',
  aliases: ['delprem', '+prem', '-prem'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, sock, args, db, prefix, commandName }) => {
    const p = prefix || '.';
    const who = resolveTarget(m, args);
    if (!who) return await m.reply.error(fill(TEXT.whosePremiumStatusDo, { prefix: p }));
    const user = db.getUser(who);
    const name = (await getDisplayName(sock, who)) || who.split('@')[0];
    const today = new Date().toLocaleDateString('en-GH');

    // Which sub-command fired: the dispatcher passes the exact word the
    // user typed as `commandName` (delprem / -prem vs addprem / +prem).
    // `resolvedName` would be 'addprem' for every alias, so it can't
    // tell them apart — use commandName, not the plugin name.
    const invoked = String(commandName || '').toLowerCase();
    const isDel = invoked === 'delprem' || invoked === '-prem';

    if (isDel) {
      db.setUser(who, { premium: false, premiumTime: 0 });
      await m.reply(fill(TEXT.successNamePremiumStatus, { name: name, today: today }));
      try {
        await sock.sendMessage(who, { text: fill(TEXT.premiumInfoNamePremium, { name: name, today: today }) });
      } catch (_) {}
      return;
    }

    const daysArg = args[0];
    if (!daysArg) return await m.reply.error(fill(TEXT.howManyDaysExample, { prefix: p, user: m.sender.split('@')[0] }));

    if (daysArg.toLowerCase() === 'permanent' || daysArg.toLowerCase() === 'permanen') {
      db.setUser(who, { premium: true, premiumTime: null });
      await m.reply(fill(TEXT.successNamePremiumStatus2, { name: name, today: today }));
      try {
        await sock.sendMessage(who, { text: fill(TEXT.premiumInfoNamePremium2, { name: name, today: today }) });
      } catch (_) {}
      return;
    }

    if (isNaN(Number(daysArg))) {
      return await m.reply.error(fill(TEXT.numbersOnlyExamplePrefix, { prefix: p, user: m.sender.split('@')[0] }));
    }
    const days = Number(daysArg);
    const now = Date.now();
    const currentExpiry = user.premiumTime ?? 0;
    const newExpiry = now < currentExpiry ? currentExpiry + DAY_MS * days : now + DAY_MS * days;
    db.setUser(who, { premium: true, premiumTime: newExpiry });
    const ends = new Date(newExpiry).toLocaleDateString('en-GH');
    await m.reply(fill(TEXT.successNameDurationDays, { name: name, days: days, today: today, ends: ends }));
    try {
      await sock.sendMessage(who, { text: fill(TEXT.premiumInfoNameDuration, { name: name, days: days, today: today, ends: ends }) });
    } catch (_) {}
  },
};
