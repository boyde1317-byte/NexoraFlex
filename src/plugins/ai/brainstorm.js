import { aiTextGenerator } from '../../assets/aiTextGenerator.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { sendAIRichReply } from '../../lib/aiRichReply.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Generates creative ideas on a topic. Usage: .brainstorm <topic>",
  usagePrefixBrainstormTopic: "Usage: `{prefix}brainstorm <topic>`\n\nExample: `{prefix}brainstorm app ideas for college students`",
  titleNexoraBrainstorm: "NEXORA • Brainstorm",
  failedBrainstormError: "Failed to brainstorm: {error}",
  markdownBrainstormTopicReplyNeed: "## 💡 BRAINSTORM: {topic}\n\n{reply}\n\n_Need more? Tap a suggestion below for another round._",
  footerNexoraThinkTank: "NEXORA • Think Tank",
  brainstormTopicReplyNeed: "💡 *BRAINSTORM: {topic}*\n\n{reply}\n\n_Need more? Hit 'More Ideas' for another round._",
  labelCopyIdeas: "📋 Copy Ideas",
  labelMoreIdeas: "💡 More Ideas",
  labelAskAi: "🤖 Ask AI",
};

export default {
  name: 'brainstorm',
  aliases: ['ideas', 'ideate'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    if (!aiTextGenerator.isEnabled()) {
      return await m.reply.error(strings.common.notConfigured);
    }
    
    const topic = args.join(' ').trim();
    if (!topic) {
      return await m.reply.info(fill(TEXT.usagePrefixBrainstormTopic, { prefix: (p) }), TEXT.titleNexoraBrainstorm);
    }

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start('Brainstorming');
      try {
        const reply = await aiTextGenerator.brainstormIdeas(topic);
        await progress.done();

        const richSent = await sendAIRichReply(sock, m.from, m, {
          markdown: fill(TEXT.markdownBrainstormTopicReplyNeed, { topic: (topic.toUpperCase()), reply }),
          tips:    [TEXT.footerNexoraThinkTank],
          suggest: [`${p}brainstorm ${topic}`, `${p}ai Tell me more about: ${topic}`],
          footer:  TEXT.footerNexoraThinkTank,
        });
        if (richSent) return;

        await mixedCard(sock, m.from, {
          text: fill(TEXT.brainstormTopicReplyNeed, { topic: (topic.toUpperCase()), reply }),
          footer: TEXT.footerNexoraThinkTank,
        }, [
          { kind: 'copy',   label: TEXT.labelCopyIdeas,      value: reply },
          { kind: 'action', label: TEXT.labelMoreIdeas,      cmd: `${p}brainstorm ${topic}` },
          { kind: 'action', label: TEXT.labelAskAi,         cmd: `${p}ai Tell me more about: ${topic}` },
        ], { quoted: m });
      } catch (err) {
        await m.reply.error(fill(TEXT.failedBrainstormError, { error: (err.message) }));
        throw err;
      }
    });
  }
};
