import crypto from 'node:crypto';
import { nativeButtons as btn } from '../../lib/nativeButtons.js';

// Edit text here
const TEXT = {
  description: 'Owner-only hand-built test card for mixed button kinds.',
  title: '🧪 MIXED CARD TEST',
  subtitle: 'Hand-built like .test2',
  body: 'One card, mixed button kinds:\naction, url (webview), WhatsApp link, webview, copy, call, reminder, and channel link.',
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
  watch: '▶️ Watch on YouTube',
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
    return await sock.relayMessage(
      m.from,
      {
        messageContextInfo: { messageSecret: crypto.randomBytes(32) },
        interactiveMessage: {
          header: { title: TEXT.title, subtitle: TEXT.subtitle },
          body: { text: TEXT.body },
          footer: { text: TEXT.footer },
          nativeFlowMessage: {
            buttons: [
              btn.quickReply(TEXT.ping, `${p}ping`),
              btn.quickReply(TEXT.menu, `${p}menu`),
              btn.openWebview(TEXT.repoUrl, REPO_URL),
              btn.ctaUrl(TEXT.chatDev, 'https://wa.me/moonson3'),
              btn.openWebview(TEXT.portfolio, 'https://moonson-portfolio.fly.dev/'),
              btn.ctaCopy(TEXT.copyRepo, REPO_URL),
              btn.ctaCall(TEXT.callDev, '+233554213856'),
              btn.ctaReminder(TEXT.reminder, 'mixedcard-test'),
              btn.ctaCancelReminder(TEXT.cancelReminder, 'mixedcard-test'),
              btn.ctaUrl(TEXT.channel, 'https://whatsapp.com/channel/0029Vb7eSHf42Dcmdd3XA326'),
              btn.openWebview(TEXT.watch, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
            ],
            messageVersion: 1,
          },
          contextInfo: { expiration: 7776000, disappearingMode: { initiator: 0 } },
        },
      },
      {
        additionalAttributes: { expiration: '7776000' },
        additionalNodes: [{
          tag: 'biz',
          attrs: {},
          content: [{
            tag: 'interactive',
            attrs: { type: 'native_flow', v: '1' },
            content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
          }],
        }],
      },
    );
  },
};
