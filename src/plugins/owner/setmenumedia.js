import fs from 'node:fs';
import path from 'node:path';
import { mediaConfig } from '../../media/mediaConfig.js';
import { mediaManager } from '../../media/mediaManager.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Ingest or update background media files (audio, image, thumbnail) for the menu system.",
  setMenuMedia: `🎨 *SET MENU MEDIA ✦* 🎨
`,
  configureSpecificBackgroundMenu: `Configure specific background menu media assets:

`,
  setAudio: `• *Set Audio:*
`,
  replyAudioPrefixSetmenumedia: "  ↳ Reply to an audio with: `{prefix}setmenumedia audio`\n",
  passLocalPathPrefix: "  ↳ Or pass a local path: `{prefix}setmenumedia audio <file_path>`\n\n",
  setImage: `• *Set Image:*
`,
  replyImagePrefixSetmenumedia: "  ↳ Reply to an image with: `{prefix}setmenumedia image`\n\n",
  setThumbnail: `• *Set Thumbnail:*
`,
  replyImagePrefixSetmenumedia2: "  ↳ Reply to an image with: `{prefix}setmenumedia thumbnail`\n\n",
  currentLoadedFiles: `📝 *Current Loaded Files:*
`,
  audio: "🔊 _Audio:_ `{audio}`\n",
  image: "🖼️ _Image:_ `{image}`\n",
  thumbnail: "📐 _Thumbnail:_ `{thumbnail}`",
  fileDoesNotExist: "File does not exist at local path: `{localPath}`",
  menuAudioFilePath: "✅ *Menu audio file path updated successfully!*\n• Path: `{localPath}`",
  replyCorrespondingMediaAudio: "Please reply to the corresponding media (audio for \"audio\", image for \"image\" or \"thumbnail\") and type `{prefix}setmenumedia {type}`",
  repliedMessageNotAudio: "The replied message is not an audio file.",
  repliedMessageNotImage: "The replied message is not an image file.",
  downloadingUpdatingMenuType: "⏳ _Downloading and updating menu {type} asset..._",
  failedDownloadAttachmentBuffer: "Failed to download attachment buffer from WhatsApp servers.",
  menuTypeUpdatedSuccessfully: "✅ *Menu {type} updated successfully!*\n• Saved relative path: `{savedPath}`",
  errorWritingMediaFile: "Error writing media file: {error}",
};

export default {
  name: 'setmenumedia',
  aliases: ['media'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const type = args[0] ? args[0].toLowerCase() : null;

    if (!type || !['audio', 'image', 'thumbnail'].includes(type)) {
      const currentConfig = mediaConfig.getMenuConfig();
      let msg = TEXT.setMenuMedia;
      msg += `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;
      msg += TEXT.configureSpecificBackgroundMenu;
      msg += TEXT.setAudio;
      msg += fill(TEXT.replyAudioPrefixSetmenumedia, { prefix: p });
      msg += fill(TEXT.passLocalPathPrefix, { prefix: p });
      msg += TEXT.setImage;
      msg += fill(TEXT.replyImagePrefixSetmenumedia, { prefix: p });
      msg += TEXT.setThumbnail;
      msg += fill(TEXT.replyImagePrefixSetmenumedia2, { prefix: p });
      msg += `━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
      msg += TEXT.currentLoadedFiles;
      msg += fill(TEXT.audio, { audio: currentConfig.audio || 'Not Set' });
      msg += fill(TEXT.image, { image: currentConfig.image || 'Not Set' });
      msg += fill(TEXT.thumbnail, { thumbnail: currentConfig.thumbnail || 'Not Set' });
      
      return await m.reply(msg);
    }

    // Check if path is passed directly (only applicable for audio)
    if (type === 'audio' && args[1]) {
      const localPath = args[1];
      const resolvedPath = path.isAbsolute(localPath) ? localPath : path.resolve(process.cwd(), localPath);
      
      if (!fs.existsSync(resolvedPath)) {
        return await m.reply.error(fill(TEXT.fileDoesNotExist, { localPath: localPath }));
      }

      mediaConfig.setMenuConfig({ audio: localPath });
      return await m.reply(fill(TEXT.menuAudioFilePath, { localPath: localPath }));
    }

    // For all other operations, we require a replied message
    if (!m.quoted) {
      return await m.reply.error(fill(TEXT.replyCorrespondingMediaAudio, { prefix: p, type: type }));
    }

    const qType = m.quoted.type;
    const msgObj = m.quoted.msg || {};
    const mimetype = msgObj.mimetype || '';

    // Validate the media type
    if (type === 'audio') {
      const isAudio = qType === 'audioMessage' || mimetype.startsWith('audio/');
      if (!isAudio) {
        return await m.reply.error(TEXT.repliedMessageNotAudio);
      }
    } else if (type === 'image' || type === 'thumbnail') {
      const isImage = qType === 'imageMessage' || mimetype.startsWith('image/');
      if (!isImage) {
        return await m.reply.error(TEXT.repliedMessageNotImage);
      }
    }

    await m.reply(fill(TEXT.downloadingUpdatingMenuType, { type: type }));

    try {
      // Download replied attachment buffer
      const buffer = await m.quoted.download();
      if (!buffer) {
        return await m.reply.error(TEXT.failedDownloadAttachmentBuffer);
      }

      // Save media through mediaManager
      const savedPath = await mediaManager.saveRepliedMedia(type, buffer, mimetype);
      return await m.reply(fill(TEXT.menuTypeUpdatedSuccessfully, { type: type, savedPath: savedPath }));
    } catch (err) {
      console.error(`Failed to ingest menu media (${type}):`, err);
      return await m.reply.error(fill(TEXT.errorWritingMediaFile, { error: err.message }));
    }
  }
};
