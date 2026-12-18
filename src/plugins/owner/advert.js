// No broadcast alias here: owner/broadcast.js owns that command.
import crypto from 'crypto';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Send an announcement as an automated greeting card (owner only). Usage: .advert <text>",
  success: "SUCCESS ✅",
  advertSentSuccessfullyBy: `✅ *Advert sent successfully by NEXORA MD*

If you have any problems, contact the Developer below.`,
  nexoraMd: "© NEXORA MD",
  contactDeveloper: "👑 Contact Developer",
  newAdvert: "📢 New Advert",
  failedSendAdvertDetails: `❌ Failed to send advert

*Details:* {error}`,
};

const OWNER_NUMBER = '233554213856';

export default {
  name: 'advert',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix, commandName }) => {
    const p = prefix || '.';
    const cmd = commandName || 'advert';
    const text = args.join(' ').trim();

    if (!text) {
      const helpMessage = `📢 *Advert Command - NEXORA MD*\n\n*How to use:*\n${p + cmd} [advert text]\n\n*Example:*\n• ${p + cmd} Hello everyone, there is an exciting promo today!\n\nDeveloped by NEXORA MD`;
      return await sock.sendMessage(m.from, { text: helpMessage }, { quoted: m });
    }

    await m.react('📢');

    const greetingBody = `${text}\n\n> NEXORA MD`;

    try {
      // Advert greeting trick
      await sock.relayMessage(m.from, {
        senderKeyDistributionMessage: {
          groupId: m.from,
          axolotlSenderKeyDistributionMessage: crypto.randomBytes(32).toString('base64'),
        },
        extendedTextMessage: {
          text: TEXT.success,
          contextInfo: {
            externalAdReply: {
              thumbnailUrl: 'https://athars.space/uploads/fee2fff3.jpg',
              thumbnail: '/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAdACADASIAAhEBAxEB/8QAFwAAAwEAAAAAAAAAAAAAAAAAAwQFAf/EACUQAAEEAQQBBAMAAAAAAAAAAAEAAgMRBAUhMUEiE1FhgRQycf/EABcBAAMBAAAAAAAAAAAAAAAAAAABAgP/xAAZEQEAAwEBAAAAAAAAAAAAAAAAAQIREiH/2gAMAwEAAhEDEQA/AAfhn2WHF+Eg3WM01cjT/WBP6Zlz5ebDFI8Br3gHxrtKLomob8aukvJDXSoa+9+JqU0MEng07Cga+FDlz8i/2H0An2MKQzB3J+huqWLqD8V7XsFObuCfdSIiGNoBb6h3NcLPPVKmXqoypXyS057zZIHamSSta5xBsk8DhCLiSQNqQSN+VWFEP//Z',
              sourceId: '376c1f20-9703-42b2-85b3-2db22af327a3',
              sourceUrl: 'https://nexora.dev',
              automatedGreetingMessageShown: true,
              greetingMessageBody: greetingBody,
              ctaPayload: 'iniciar_chat',
              automatedGreetingMessageCtaType: 'START_CHAT',
            },
          },
        },
      }, {});

      // Button to the NEXORA MD Developer
      await sock.sendMessage(m.from, {
        text: TEXT.advertSentSuccessfullyBy,
        footer: TEXT.nexoraMd,
        templateButtons: [
          {
            index: 1,
            urlButton: {
              displayText: TEXT.contactDeveloper,
              url: 'https://wa.me/moonson3',
            },
          },
          {
            index: 2,
            quickReplyButton: {
              displayText: TEXT.newAdvert,
              id: `${p}advert`,
            },
          },
        ],
      }, { quoted: m });

      await m.react('✅');
    } catch (error) {
      console.error('🚫 Error in the advert command:', error);
      await m.react('❌');
      return await sock.sendMessage(m.from, { text: fill(TEXT.failedSendAdvertDetails, { error: error.message }) }, { quoted: m });
    }
  },
};
