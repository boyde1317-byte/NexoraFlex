/**
 * math.js — .math <problem> — live showcase of native LaTeX rendering
 * (GenAILatexItem inline entities, fork v0.3.18-r6; aiRichReply now
 * Fallback: mixed card with plain text.
 */

import { getAiClient, hasApiKey } from '../../assets/aiClient.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { sendAIRichReply } from '../../lib/aiRichReply.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Step-by-step math solver with native LaTeX. Usage: .math <problem>",
  usagePrefixMathProblem: "Usage: `{prefix}math <problem>`\n\nExamples:\n• `{prefix}math solve x^2 + 5x + 6 = 0`\n• `{prefix}math integral of x*e^x dx`\n• `{prefix}math 15% of 2400`\n• `{prefix}math prove sin²x + cos²x = 1`",
  titleNexoraMath: "NEXORA • Math",
  mathErrorError: "Math error: {error}",
  labelAnotherProblem: "🔁 Another Problem",
  labelAskAi: "🧠 Ask AI",
  labelCopySolution: "📋 Copy Solution",
};

const MATH_SYSTEM_PROMPT =
  'You are Nexora, a sharp math tutor inside WhatsApp. Solve the problem step by step, briefly. ' +
  'Wrap EVERY equation and expression in $...$ LaTeX (inline math only, e.g. $x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}$). ' +
  'Plain words between steps. Finish with a line starting "Answer:" followed by the final result in $...$. ' +
  'No preamble, no generic AI cliches.';

export default {
  name: 'math',
  aliases: ['solve'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 6000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';

    if (!hasApiKey()) {
      return await m.reply.error(
        strings.common.notConfigured
      );
    }

    const problem = args.join(' ').trim();
    if (!problem) {
      return await m.reply.info(
        fill(TEXT.usagePrefixMathProblem, { prefix: (p) }),
        TEXT.titleNexoraMath
      );
    }

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start('Calculating');
      try {
        const ai = getAiClient();
        const res = await ai.models.generateContent({
          model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
          contents: { parts: [{ text: problem }] },
          config: { systemInstruction: MATH_SYSTEM_PROMPT },
        });
        const reply = (res?.candidates?.[0]?.content?.parts || [])
          .map((part) => part.text)
          .filter(Boolean)
          .join('\n')
          .trim();
        await progress.done();

        if (!reply) throw new Error('empty response');

        const shortProblem = problem.length > 80 ? problem.slice(0, 77) + '…' : problem;

        const richSent = await sendAIRichReply(sock, m.from, m, {
          markdown: reply,
          suggest: [`.math ${shortProblem}`, '.math', '.menu'],
          footer: TEXT.titleNexoraMath,
        });
        if (richSent) return;

        await mixedCard(sock, m.from, {
          text: reply,
          footer: TEXT.titleNexoraMath,
        }, [
          { kind: 'action', label: TEXT.labelAnotherProblem, cmd: `${p}math` },
          { kind: 'action', label: TEXT.labelAskAi, cmd: `${p}ai ${shortProblem}` },
          { kind: 'copy', label: TEXT.labelCopySolution, value: reply },
        ], { quoted: m });
      } catch (err) {
        await progress.done();
        await m.reply.error(fill(TEXT.mathErrorError, { error: (err.message) }));
      }
    });
  },
};
