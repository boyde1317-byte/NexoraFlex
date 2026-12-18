import { mediaConfig } from '../../media/mediaConfig.js';
import { mediaManager } from '../../media/mediaManager.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Enable/disable menu thumbnails or save the replied image as the menu thumbnail.",
  repliedMessageNotImage: "The replied message is not an image. Please reply to an image to set it as a thumbnail.",
  downloadingUpdatingMenuThumbnail: "⏳ _Downloading and updating menu thumbnail..._",
  failedDownloadRepliedImage: "Failed to download replied image buffer.",
  menuThumbnailUpdatedSuccessfully: "✅ *Menu thumbnail updated successfully!*\nSaved to: `{relativePath}`",
  errorSettingThumbnailError: "Error setting thumbnail: {error}",
  usagePrefixSetthumbnailOff: "⚠️ *Usage:* `{prefix}setthumbnail on/off` or reply to an image to set it as the menu thumbnail.\n\n_Current setting:_ *{current}*",
  menuThumbnailDisplayNow: "✅ *Menu thumbnail display is now turned {state}*",
};

export default {
  name: 'setthumbnail',
  aliases: ['thumbnail', 'thumb'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    // If user is replying to an image, update the thumbnail file
    if (m.quoted) {
      const qType = m.quoted.type;
      const isImage = qType === 'imageMessage' || m.quoted.message?.imageMessage;
      
      if (!isImage) {
        return await m.reply.error(TEXT.repliedMessageNotImage);
      }

      await m.reply(TEXT.downloadingUpdatingMenuThumbnail);
      try {
        const buffer = await m.quoted.download();
        if (!buffer) {
          return await m.reply.error(TEXT.failedDownloadRepliedImage);
        }

        const relativePath = await mediaManager.saveRepliedMedia('thumbnail', buffer, 'image/jpeg');
        return await m.reply(fill(TEXT.menuThumbnailUpdatedSuccessfully, { relativePath: relativePath }));
      } catch (err) {
        console.error('Failed to set thumbnail from replied image:', err);
        return await m.reply.error(fill(TEXT.errorSettingThumbnailError, { error: err.message }));
      }
    }

    // Otherwise, handle the toggle setting (on/off)
    const input = args[0] ? args[0].toLowerCase() : null;

    if (!input || (input !== 'on' && input !== 'off')) {
      const current = mediaConfig.get('menuThumbnail') ? 'ON' : 'OFF';
      return await m.reply(fill(TEXT.usagePrefixSetthumbnailOff, { prefix: p, current: current }));
    }

    const value = input === 'on';
    mediaConfig.set('menuThumbnail', value);

    await m.reply(fill(TEXT.menuThumbnailDisplayNow, { state: value ? 'ON 🖼️' : 'OFF 📭' }));
  }
};
