import { aiTextGenerator } from '../../assets/aiTextGenerator.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { sendAIRichReply } from '../../lib/aiRichReply.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Analyzes code for bugs and provides a fix. Usage: .debug <code> or reply to code.",
  usagePrefixDebugCode: "Usage: `{prefix}debug <code>` or reply to a message containing code.",
  titleNexoraDebug: "NEXORA • Debug",
  failedDebugCodeError: "Failed to debug code: {error}",
  markdownCodeDebuggerReply: "*🐛 CODE DEBUGGER*\n\n{reply}",
  footerNexoraBugHunter: "NEXORA • Bug Hunter",
  codeDebuggerReply: "🐛 *CODE DEBUGGER*\n\n{reply}",
  labelCopyResponse: "📋 Copy Response",
  labelGenerateCode: "✏️ Generate Code",
  labelProofreadText: "📝 Proofread Text",
};

export default {
  name: 'debug',
  aliases: ['fixcode'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    if (!aiTextGenerator.isEnabled()) {
      return await m.reply.error(strings.common.notConfigured);
    }
    
    let code = args.join(' ').trim();
    if (m.quoted && !code) {
      code = m.quoted.text;
    }
    
    if (!code) {
      return await m.reply.info(fill(TEXT.usagePrefixDebugCode, { prefix: (p) }), TEXT.titleNexoraDebug);
    }

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start('Debugging code');
      try {
        const reply = await aiTextGenerator.debugCode(code);
        await progress.done();

        const richSent = await sendAIRichReply(sock, m.from, m, {
          markdown: fill(TEXT.markdownCodeDebuggerReply, { reply }),
          tips:    [TEXT.footerNexoraBugHunter],
          suggest: [`${p}code`, `${p}proofread`, '.menu'],
          footer:  TEXT.footerNexoraBugHunter,
        });
        if (richSent) return;

        await mixedCard(sock, m.from, {
          text: fill(TEXT.codeDebuggerReply, { reply }),
          footer: TEXT.footerNexoraBugHunter,
        }, [
          { kind: 'copy',   label: TEXT.labelCopyResponse,    value: reply },
          { kind: 'action', label: TEXT.labelGenerateCode,    cmd: `${p}code` },
          { kind: 'action', label: TEXT.labelProofreadText,   cmd: `${p}proofread` },
        ], { quoted: m });
      } catch (err) {
        await m.reply.error(fill(TEXT.failedDebugCodeError, { error: (err.message) }));
        throw err;
      }
    });
  }
};
