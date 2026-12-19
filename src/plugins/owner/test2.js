import crypto from 'crypto';
import { nativeButtons as btn } from '../../lib/nativeButtons.js';

// Edit text here
const TEXT = {
  description: "Owner-only test card carrying every native-flow button type.",
};

const DEV_NUMBER = '233554213856';
const REPO_URL = 'https://github.com/boyde1317-byte/NexoraFlex';
const PRODUCT_ID = '8816262248471474';

export default {
  name: 'test2',
  aliases: ['allbutton'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { owner: true },
  execute: async ({ m, sock }) => {
    await sock.relayMessage(
      m.from,
      {
        messageContextInfo: {
          messageSecret: crypto.randomBytes(32),
        },
        interactiveMessage: {
          header: { title: 'NEXORA MD - Test All Buttons', subtitle: 'All native-flow types' },
          body: { text: `This is a test of all the WhatsApp buttons that exist, including rare ones that are not widely known yet.\n\n© NEXORA MD - @moonson3` },
          footer: { text: 'NEXORA MD - All Buttons Complete' },
          nativeFlowMessage: {
            buttons: [
              btn.quickReply('⚡ Quick Reply Menu', '.menu'),
              btn.quickReply('🏓 Quick Reply Ping', '.ping'),
              btn.quickReply('👑 Quick Reply Owner', '.owner'),
              btn.ctaUrl('📢 GitHub Repo', REPO_URL),
              btn.ctaUrl('👑 Developer', 'https://wa.me/moonson3'),
              btn.ctaUrl('🌐 Website', 'https://github.com'),
              btn.openWebview('Open WebView', REPO_URL),
              btn.ctaCopy('📋 Copy Dev Number', `+${DEV_NUMBER}`),
              btn.ctaCopy('📋 Copy Repo', REPO_URL),
              btn.ctaCopy('📋 Copy Script', 'NEXORA MD'),
              btn.ctaCall('📞 Call Owner', `+${DEV_NUMBER}`),
              btn.ctaReminder('⏰ Set Reminder'),
              btn.ctaCancelReminder('❌ Cancel Reminder'),
              btn.sendLocation(),
              btn.addressMessage(),
              btn.mpm(PRODUCT_ID),
              btn.viewCatalog(DEV_NUMBER, PRODUCT_ID),
              btn.paymentDetails('NEXORA123'),
              btn.reviewAndPay({
                referenceId: 'NEXORA-ALLBTN',
                phone: `+${DEV_NUMBER}`,
                institution: 'NEXORA MD - Total Features',
                beneficiary: REPO_URL,
              }),
              btn.galaxy(),
              btn.singleSelect({
                title: '📋 Main Menu',
                sections: [{
                  title: 'NEXORA MD', highlight_label: 'Main',
                  rows: [
                    { header: 'BOT', title: 'All Menus', description: 'View all commands', id: '.menu' },
                    { header: 'BOT', title: 'Ping Bot', description: 'Check bot speed', id: '.ping' },
                    { header: 'BOT', title: 'Bot Info', description: 'Runtime info', id: '.info' },
                  ],
                }],
                icon: 'DEFAULT',
              }),
              btn.singleSelect({
                title: '⭐ Tools Menu',
                sections: [{
                  title: 'Advanced Tools', highlight_label: 'Tools',
                  rows: [
                    { header: 'TOOLS', title: 'To URL', description: 'Upload and get a link', id: '.tourl' },
                    { header: 'TOOLS', title: 'Sticker', description: 'Create a sticker', id: '.s' },
                    { header: 'TOOLS', title: 'To Image', description: 'Convert to image', id: '.toimg' },
                  ],
                }],
                icon: 'REVIEW',
              }),
              btn.singleSelect({
                title: '🎁 Promo Menu',
                sections: [{
                  title: 'NEXORA MD Promo', highlight_label: 'Promo',
                  rows: [
                    { header: 'PROMO', title: 'GitHub Repo', description: 'See the source code', id: '.menu' },
                    { header: 'PROMO', title: 'Contact Dev', description: 'Chat with the developer', id: '.owner' },
                  ],
                }],
                icon: 'PROMOTION',
              }),
              btn.singleSelect({
                title: '📄 Documents Menu',
                sections: [{
                  title: 'Documentation', highlight_label: 'Docs',
                  rows: [
                    { header: 'DOCS', title: 'Help', description: 'Usage guide', id: '.help' },
                    { header: 'DOCS', title: 'Terms', description: 'Terms & conditions', id: '.rules' },
                  ],
                }],
                icon: 'DOCUMENT',
              }),
            ],
            messageParamsJson: JSON.stringify({ limited_time_offer: { text: 'NEXORA MD - Latest Version', url: REPO_URL, copy_code: 'NEXORA MD', expiration_time: 4102444800000 } }),
            messageVersion: 1,
          },
          contextInfo: { expiration: 7776000, disappearingMode: { initiator: 0 } },
        },
      },
      {
        additionalAttributes: { expiration: '7776000' },
        additionalNodes: [{
          tag: 'biz', attrs: {},
          content: [{ tag: 'interactive', attrs: { type: 'native_flow', v: '1' }, content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }] }],
        }],
      }
    );
  },
};
