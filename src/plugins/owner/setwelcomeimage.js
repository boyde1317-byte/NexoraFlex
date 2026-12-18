import { greetingConfig } from '../../greetings/greetingConfig.js';
import fs from 'node:fs';
import path from 'node:path';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Set custom background image for welcome cards (image or URL).",
  downloadingCustomWelcomeImage: "Downloading custom welcome image...",
  failedDownloadImageBuffer: "Failed to download image buffer.",
  successfullySavedWelcomeCard: "Successfully saved welcome card image on disk!",
  errorSavingImageError: "Error saving image: {error}",
  successfullyConfiguredCustomWelcome: "Successfully configured custom welcome image URL!",
  replyImageSupplyValid: "Please reply to an image or supply a valid image URL with `{prefix}setwelcomeimage`.",
};

export default {
  name: 'setwelcomeimage',
  aliases: ['setwcimg', 'wcimg'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    if (m.quoted) {
      const qType = m.quoted.type;
      const msgObj = m.quoted.msg || {};
      const mimetype = msgObj.mimetype || '';

      const isImage = qType === 'imageMessage' || mimetype.startsWith('image/');
      if (isImage) {
        await m.reply.loading(TEXT.downloadingCustomWelcomeImage);
        try {
          const buffer = await m.quoted.download();
          if (!buffer) return await m.reply.error(TEXT.failedDownloadImageBuffer);

          const ext = mimetype.includes('png') ? '.png' : '.jpg';
          const filename = `welcome_bg_${Date.now()}${ext}`;
          const savePath = path.join(process.cwd(), 'media', 'greetings', 'welcome');
          
          if (!fs.existsSync(savePath)) {
            fs.mkdirSync(savePath, { recursive: true });
          }

          const fileFullPath = path.join(savePath, filename);
          fs.writeFileSync(fileFullPath, buffer);

          greetingConfig.setWelcomeImage(fileFullPath);
          return await m.reply.success(TEXT.successfullySavedWelcomeCard);
        } catch (err) {
          return await m.reply.error(fill(TEXT.errorSavingImageError, { error: err.message }));
        }
      }
    }

    if (args[0] && (args[0].startsWith('http://') || args[0].startsWith('https://'))) {
      greetingConfig.setWelcomeImage(args[0]);
      return await m.reply.success(TEXT.successfullyConfiguredCustomWelcome);
    }

    return await m.reply.warn(fill(TEXT.replyImageSupplyValid, { prefix: p }));
  }
};
