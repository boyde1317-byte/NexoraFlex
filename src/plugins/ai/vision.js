import { aiTextGenerator } from '../../assets/aiTextGenerator.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { sendAIRichReply } from '../../lib/aiRichReply.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { downloadMediaMessage } from 'baileys';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Analyzes an image using AI. Reply to an image with .vision [prompt].",
  usageReplyImagePrefix: "Usage: Reply to an image with `{prefix}vision <optional prompt>`",
  titleNexoraVision: "NEXORA • Vision",
  failedDownloadImage: "Failed to download image.",
  markdownAiVisionAnalysisPrompt: "*👁️ AI VISION ANALYSIS*\n\n_Prompt: {prompt}_\n\n{reply}",
  footerNexoraVision: "NEXORA • Vision ✦",
  aiVisionAnalysisPrompt: "👁️ *AI VISION ANALYSIS*\n\n*Prompt:* {prompt}\n\n{reply}",
  labelCopyAnalysis: "📋 Copy Analysis",
  labelAnalyzeAnother: "👁️ Analyze Another",
  labelAskAi: "🤖 Ask AI",
};

export default {
  name: 'vision',
  aliases: ['analyze', 'imageai'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix, rawMessage }) => {
    const p = prefix || '.';
    if (!aiTextGenerator.isEnabled()) {
      return await m.reply.error(strings.common.notConfigured);
    }
    
    // Ensure there is an image to analyze
    const isImage = m.msg?.mimetype?.includes('image') || m.quoted?.mimetype?.includes('image');
    if (!isImage) {
      return await m.reply.info(fill(TEXT.usageReplyImagePrefix, { prefix: (p) }), TEXT.titleNexoraVision);
    }

    const prompt = args.join(' ').trim() || 'Describe this image in detail.';

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start('Analyzing image');
      try {
        const targetMessage = m.quoted ? rawMessage.message.extendedTextMessage.contextInfo.quotedMessage : rawMessage.message;
        const targetType = Object.keys(targetMessage)[0];
        
        const buffer = await downloadMediaMessage(
          { key: m.quoted ? m.msg.contextInfo.stanzaId : m.key, message: targetMessage },
          'buffer',
          {},
          { logger: console, reuploadRequest: sock.updateMediaMessage }
        );

        if (!buffer) throw new Error(TEXT.failedDownloadImage);

        // Use actual detected mime type instead of hardcoding jpeg
        const detectedMime = m.quoted?.mimetype || m.msg?.mimetype || 'image/jpeg';
        const reply = await aiTextGenerator.analyzeImage(buffer, prompt, detectedMime);
        await progress.done();
        
        const richSent = await sendAIRichReply(sock, m.from, m, {
          markdown: fill(TEXT.markdownAiVisionAnalysisPrompt, { prompt, reply }),
          tips:    [TEXT.footerNexoraVision],
          suggest: [`${p}vision`, `${p}ai`, '.menu'],
          footer:  TEXT.footerNexoraVision,
        });
        if (richSent) return;

        await mixedCard(sock, m.from, {
          text: fill(TEXT.aiVisionAnalysisPrompt, { prompt, reply }),
          footer: TEXT.footerNexoraVision,
        }, [
          { kind: 'copy',   label: TEXT.labelCopyAnalysis,     value: reply },
          { kind: 'action', label: TEXT.labelAnalyzeAnother,  cmd: `${p}vision` },
          { kind: 'action', label: TEXT.labelAskAi,           cmd: `${p}ai` },
        ], { quoted: m });
      } catch (err) {
        await progress.fail(`Failed to analyze image: ${(err.message || '').replace(/key=[A-Za-z0-9_-]+/gi, 'key=[REDACTED]')}`);
      }
    });
  }
};
