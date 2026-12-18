import { aiAssetGenerator } from '../../assets/aiAssetGenerator.js';
import { assetValidator } from '../../assets/assetValidator.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { sendGeneratedImage } from '../../lib/imageDelivery.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Generates a custom image from a prompt using Cloudflare Workers AI.",
  imageGenerationDisabledSet: "Image generation is disabled. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (or CF_ACCOUNT_ID and CF_API_TOKEN).",
  providePrompt: "Please provide a prompt.",
  generatingImageViaAi: "Generating image via AI...",
  promptCleanPromptComposition: `✦ *Prompt:* {cleanPrompt}
✦ *Composition:* {square}`,
  failedGenerateImageError: "Failed to generate image: {error}",
};

export default {
  name: 'generateimage',
  aliases: ['genimage', 'imagine'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 5000,
  execute: async ({ m, sock, args }) => {
    if (!aiAssetGenerator.isEnabled()) {
      return await m.reply.error(TEXT.imageGenerationDisabledSet);
    }

    const prompt = args.join(' ').trim();
    if (!prompt) {
      return await m.reply.warn(TEXT.providePrompt);
    }

    await m.reply.loading(TEXT.generatingImageViaAi);

    await withReactionStatus(m, async () => {
      try {
        const lowerPrompt = prompt.toLowerCase();
        const isWide = lowerPrompt.includes('banner') || lowerPrompt.includes('background') || lowerPrompt.includes('landscape') || lowerPrompt.includes('--wide');
        const aspectRatio = isWide ? '16:9' : '1:1';
        const cleanPrompt = prompt.replace('--wide', '').trim();

        const buffer = await aiAssetGenerator.generateImage(cleanPrompt, aspectRatio);
        const optimized = assetValidator.optimize(buffer);

        await sendGeneratedImage(sock, m, {
          image: optimized,
          caption: fill(TEXT.promptCleanPromptComposition, { cleanPrompt: cleanPrompt, square: isWide ? 'wide' : 'square' }),
          sendOptions: { quoted: m }
        });

      } catch (err) {
        await m.reply.error(fill(TEXT.failedGenerateImageError, { error: err.message }));
        throw err;
      }
    });
  }
};
