import { assetManager } from '../../assets/assetManager.js';
import { aiAssetGenerator } from '../../assets/aiAssetGenerator.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Regenerates all AI-powered bot assets using Cloudflare Workers AI.",
  imageGenerationDisabledSet: "Image generation is disabled. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (or CF_ACCOUNT_ID and CF_API_TOKEN).",
  regeneratingAllVisualAssets: "Regenerating all visual assets via AI. This might take a minute.",
  allAiAssetsRegenerated: "All AI assets regenerated successfully.",
  failedRegenerateAssetsError: "Failed to regenerate assets: {error}",
};

export default {
  name: 'generateassets',
  aliases: ['genassets', 'makeassets'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 5000,
  execute: async ({ m }) => {
    if (!aiAssetGenerator.isEnabled()) {
      return await m.reply.error(TEXT.imageGenerationDisabledSet);
    }

    await m.reply.loading(TEXT.regeneratingAllVisualAssets);
    try {
      await assetManager.regenerateAll();
      await m.reply.success(TEXT.allAiAssetsRegenerated);
    } catch (err) {
      await m.reply.error(fill(TEXT.failedRegenerateAssetsError, { error: err.message }));
    }
  }
};
