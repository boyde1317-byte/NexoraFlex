import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Send an announcement styled as an automated greeting card.',
  usage: '📢 *Announcement Command*\n\n*Usage:*\n{prefix}announcement [announcement text]\n\n*Example:*\n• {prefix}announcement hello',
  greetingBody: '{text}\n\n> {botName}',
  done: 'DONE ✅',
  failed: '❌ Failed to send announcement\n\n{error}',
};

// The relay blobs below are part of the greeting-card mechanism; do not clean them up.
export default {
  name: 'announcement',
  aliases: ['ad'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const text = args.join(' ').trim();

    if (!text) {
      return await m.reply(fill(TEXT.usage, { prefix: p }));
    }

    try { await m.react('📢'); } catch (_) {}

    const greetingBody = fill(TEXT.greetingBody, { text, botName: brand.name });

    try {
      await sock.relayMessage(m.from, {
        senderKeyDistributionMessage: {
          groupId: '120363409081009083@g.us',
          axolotlSenderKeyDistributionMessage: 'Mwim6ND6BRCnDRogjMm2TC7HotXA68Nmk2zXg4hAvrWASgcGMeavcvL3R/EiIQVnxnpnAetl0rySQOwKtn4GmB86hX0MLxA5qC8F5wk9Xg==',
        },
        extendedTextMessage: {
          text: TEXT.done,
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

      try { await m.react('✅'); } catch (_) {}
    } catch (error) {
      console.error('🚫 Error in announcement command:', error);
      try { await m.react('❌'); } catch (_) {}
      return await m.reply(fill(TEXT.failed, { error: error.message }));
    }
  },
};
