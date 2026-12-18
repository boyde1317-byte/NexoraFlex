// Owner-only: each account costs API credits.
import { jaky } from '../../lib/webApis.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Create Alight Motion Pro accounts. Usage: .alight bulk [n] (owner)",
  alightMotionProAlight: "*ALIGHT MOTION PRO*\n\n`.alight bulk [n]` — create Pro account(s)\n\nEach account costs 1 API credit. Max 5 per call.",
  apiKeyNotConfigured: "API key is not configured — set `JAKY_API_KEY` in .env.",
  accountCreationFailed: "Account creation failed.",
  alightMotionProCost: `*{i}. Alight Motion Pro* (cost: {value})
`,
  email: "✉️ `{email}`\n",
  password: "🔑 `{password}`",
  inboxAccessHttpsMail: "Inbox access: https://mail.tm — log in with the email + password above.",
  emailPassword: "Email: {email} | Password: {password}",
};

export default {
  name: 'alight',
  aliases: ['alightmotion'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 30000,
  permissions: { owner: true },

  execute: async ({ m, args, sock }) => {
    const sub = (args[0] || '').toLowerCase();
    if (sub !== 'bulk') {
      return await m.reply.info(
        TEXT.alightMotionProAlight,
        'ALIGHT'
      );
    }

    if (!jaky.hasKey()) {
      return await m.reply.error(TEXT.apiKeyNotConfigured);
    }

    const count = Math.min(Math.max(parseInt(args[1], 10) || 1, 1), 5);

    await m.react('⏳');
    const res = await jaky.post('/v1/alight-motion/bulk', { count }, 300000);

    const accounts = res.data?.data || (res.data?.email ? [res.data] : null);
    if (!res.ok || !accounts?.length) {
      return await m.reply.error(res.data?.msg || TEXT.accountCreationFailed);
    }

    const lines = accounts.map((a, i) =>
      fill(TEXT.alightMotionProCost, { i: i + 1, value: res.data.costDeducted ?? '—' }) +
      fill(TEXT.email, { email: a.email }) +
      fill(TEXT.password, { password: a.password })
    );

    // send as a copy card so the credentials are one tap to copy
    return await copyResultCard(sock, m.from, {
      text: lines.join('\n\n'),
      footer: TEXT.inboxAccessHttpsMail,
      copyValue: accounts[0]?.password ? fill(TEXT.emailPassword, { email: accounts[0].email, password: accounts[0].password }) : undefined,
      icon: '🎬',
    }, { quoted: m });
  },
};
