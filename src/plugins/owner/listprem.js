import { getDisplayName } from '../../lib/displayName.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  daysHoursMinutes: "{days} Days {hours} Hours {minutes} Minutes",
  description: "List premium users and their remaining premium time (owner only).",
  premiumSubscription: `• *PREMIUM SUBSCRIPTION*

`,
  numberNameActivePeriod: `∝───────•••───────
◦  *{number}*
•  {name}
*Active period*: {premiumTime}
∝───────•••───────
`,
  totalPremiumTotalPremium: `┌  ◦  Total Premium : *{totalPremium}*
`,
  upgradePremiumOwner: "└  ◦  Upgrade Premium: *.owner*",
};

function formatRemaining(ms) {
  if (ms === null || ms === undefined) return 'Permanent';
  const diff = Math.max(0, Number(ms) - Date.now());
  if (diff <= 0) return 'Expired';
  const days = Math.floor(diff / (24 * 60 * 60 * 1000));
  const hours = Math.floor(diff / (60 * 60 * 1000)) % 24;
  const minutes = Math.floor(diff / (60 * 1000)) % 60;
  return fill(TEXT.daysHoursMinutes, { days: days, hours: hours, minutes: minutes });
}

export default {
  name: 'listprem',
  aliases: ['listpremium'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, sock, db }) => {
    const users = db?.data?.users || {};
    const premiumJids = Object.keys(users).filter((jid) => users[jid]?.premium);
    let response = TEXT.premiumSubscription;
    let totalPremium = 0;

    for (const jid of premiumJids) {
      const user = users[jid] || {};
      const number = jid.split('@')[0];
      const name = await getDisplayName(sock, jid);
      const premiumTime = user.premiumTime ?? 0;
      response += fill(TEXT.numberNameActivePeriod, { number: number, name: name, premiumTime: formatRemaining(premiumTime === 0 ? Date.now() : premiumTime) });
      totalPremium++;
    }

    response += fill(TEXT.totalPremiumTotalPremium, { totalPremium: totalPremium });
    response += TEXT.upgradePremiumOwner;

    return await m.reply(response, { mentions: premiumJids });
  },
};
