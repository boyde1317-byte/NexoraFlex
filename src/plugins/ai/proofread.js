import { aiTextGenerator } from '../../assets/aiTextGenerator.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { sendAIRichReply } from '../../lib/aiRichReply.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Proofreads and corrects grammar/spelling. Usage: .proofread <text> or reply to a message.",
  usagePrefixProofreadText: "Usage: `{prefix}proofread <text>` or reply to a message with `{prefix}proofread`",
  titleNexoraProofread: "NEXORA • Proofread",
  failedProofreadError: "Failed to proofread: {error}",
  markdownProofreadTextReplyPolished: "✅ *PROOFREAD TEXT*\n\n{reply}\n\n_Polished. Ready to send._",
  footerNexoraRedPen: "NEXORA • Red Pen",
  labelCopyFixedText: "📋 Copy Fixed Text",
  labelProofreadAgain: "🔄 Proofread Again",
  labelTranslate: "🌐 Translate It",
};

export default {
  name: 'proofread',
  aliases: ['grammar', 'fixtext'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    if (!aiTextGenerator.isEnabled()) {
      return await m.reply.error(strings.common.notConfigured);
    }
    
    let text = args.join(' ').trim();
    if (m.quoted && !text) {
      text = m.quoted.text;
    }
    
    if (!text) {
      return await m.reply.info(fill(TEXT.usagePrefixProofreadText, { prefix: (p) }), TEXT.titleNexoraProofread);
    }

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start('Proofreading');
      try {
        const reply = await aiTextGenerator.proofreadText(text);
        await progress.done();

        const richSent = await sendAIRichReply(sock, m.from, m, {
          markdown: fill(TEXT.markdownProofreadTextReplyPolished, { reply }),
          tips:    [TEXT.footerNexoraRedPen],
          suggest: [`${p}proofread`, `${p}translate`, '.menu'],
          footer:  TEXT.footerNexoraRedPen,
        });
        if (richSent) return;

        await mixedCard(sock, m.from, {
          text: fill(TEXT.markdownProofreadTextReplyPolished, { reply }),
          footer: TEXT.footerNexoraRedPen,
        }, [
          { kind: 'copy',   label: TEXT.labelCopyFixedText,  value: reply },
          { kind: 'action', label: TEXT.labelProofreadAgain,   cmd: `${p}proofread` },
          { kind: 'action', label: TEXT.labelTranslate,      cmd: `${p}translate` },
        ], { quoted: m });
      } catch (err) {
        await m.reply.error(fill(TEXT.failedProofreadError, { error: (err.message) }));
        throw err;
      }
    });
  }
};
