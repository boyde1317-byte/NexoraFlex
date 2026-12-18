import { aiTextGenerator } from '../../assets/aiTextGenerator.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { richCodeCard, mixedCard } from '../../lib/interactiveKit.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Generate code with Nexora AI. Usage: .code <what to build>",
  usagePrefixCodeWhat: "Usage: `{prefix}code <what to build>`\n\nExample: `{prefix}code a python function to reverse a linked list`",
  titleNexoraCodeGen: "NEXORA • Code Gen",
  iCouldnGenerateCode: "I couldn't generate that code: {error}",
  footerNexoraGroq: "NEXORA • Groq ✦",
  labelCopyCode: "📋 Copy Code",
  labelGenerateAnother: "✏️ Generate Another",
  valueBugsReplyPrompt: "{value}_Bugs? Reply to your prompt with_ `.debug` _to fix them._",
};

function parseCodeReply(reply) {
  const match = reply.match(/```([a-zA-Z0-9+#.-]*)\n([\s\S]*?)```/);
  if (!match) {
    return { language: 'text', code: reply.trim(), explanation: '' };
  }
  const [full, lang, code] = match;
  const explanation = reply.replace(full, '').trim();
  return { language: lang || 'text', code: code.trim(), explanation };
}

export default {
  name: 'code',
  aliases: ['codegen', 'coder'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 6000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    if (!aiTextGenerator.isEnabled()) {
      return await m.reply.error(
        strings.common.notConfigured
      );
    }

    const prompt = args.join(' ').trim();
    if (!prompt) {
      return await m.reply.info(
        fill(TEXT.usagePrefixCodeWhat, { prefix: (p) }),
        TEXT.titleNexoraCodeGen
      );
    }

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start('Generating code');
      try {
        const reply = await aiTextGenerator.generateCode(prompt);
        await progress.done();
        const { language, code, explanation } = parseCodeReply(reply);

        // Falls back internally to a monospace card with a copy button.
        try {
          const caption = fill(TEXT.valueBugsReplyPrompt, { value: ((explanation ? `${explanation}\n\n` : '')) });
          await richCodeCard(sock, m.from, {
            code, language, caption,
            footer: TEXT.footerNexoraGroq,
          }, { quoted: m });
        } catch (_) {
          await mixedCard(sock, m.from, {
            text:   (explanation ? `✦ *Nexora Code*\n\n${explanation}\n\n` : '✦ *Nexora Code*\n\n') + `\`\`\`${language}\n${code}\n\`\`\``,
            footer: TEXT.footerNexoraGroq,
          }, [
            { kind: 'copy',   label: TEXT.labelCopyCode,       value: code },
            { kind: 'action', label: TEXT.labelGenerateAnother, cmd: `${p}code` },
          ], { quoted: m });
        }
      } catch (err) {
        await m.reply.error(fill(TEXT.iCouldnGenerateCode, { error: (err.message) }));
        throw err;
      }
    });
  }
};
