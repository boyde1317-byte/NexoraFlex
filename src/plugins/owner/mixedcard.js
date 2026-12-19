import { mixedCard } from '../../lib/interactiveKit.js';

// Edit text here
const TEXT = {
  description: 'Owner-only test card for mixedCard button kinds.',
  body: '🧪 *MIXED CARD TEST*\n\nOne card, mixed button kinds:\naction, url (webview), WhatsApp link, webview, copy, call, reminder, and channel link.',
  footer: 'NEXORA MD • mixedCard',
  ping: '🏓 Ping',
  menu: '📋 Menu',
  repoUrl: '🌐 Repo (webview)',
  chatDev: '💬 Chat Dev',
  portfolio: '🖥️ Portfolio',
  copyRepo: '📋 Copy Repo',
  callDev: '📞 Call Dev',
  reminder: '⏰ Reminder',
  cancelReminder: '❌ Cancel Reminder',
  channel: '📢 Channel',
};

const REPO_URL = 'https://github.com/boyde1317-byte/NexoraFlex';

export default {
  name: 'mixedcard',
  aliases: ['testmixedcard'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { owner: true },
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    return await mixedCard(sock, m.from, {
      text: TEXT.body,
      footer: TEXT.footer,
    }, [
      { kind: 'action', label: TEXT.ping, cmd: `${p}ping` },
      { kind: 'action', label: TEXT.menu, cmd: `${p}menu` },
      { kind: 'url', label: TEXT.repoUrl, url: REPO_URL },
      { kind: 'url', label: TEXT.chatDev, url: 'https://wa.me/moonson3' },
      { kind: 'webview', label: TEXT.portfolio, title: 'moonson', url: 'https://moonson-portfolio.fly.dev/' },
      { kind: 'copy', label: TEXT.copyRepo, value: REPO_URL },
      { kind: 'call', label: TEXT.callDev, phone: '+233554213856' },
      { kind: 'reminder', label: TEXT.reminder },
      { kind: 'cancelReminder', label: TEXT.cancelReminder },
      { kind: 'url', label: TEXT.channel, url: 'https://whatsapp.com/channel/0029Vb7eSHf42Dcmdd3XA326' },
    ], { quoted: m });
  },
};
