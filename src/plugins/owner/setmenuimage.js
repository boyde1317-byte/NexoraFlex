import fs from 'node:fs';
import path from 'node:path';
import { menuManager } from '../../menu/manager.js';
import { imageManager } from '../../images/imageManager.js';
import { imageConfig } from '../../images/imageConfig.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Saves a menu image, or sets a morning/afternoon/evening image from a URL or local path.",
  localImageDoesNot: "Local image does not exist: `{sourceArg}`",
  imageUrlInvalid: "That image URL is invalid.",
  setPeriodMenuImage: "Set the *{period}* menu image for *{name}*.",
  replyImageUsePrefix: "Reply to an image, or use `{prefix}setmenuimage <morning|afternoon|evening> <url-or-local-path>` for *{name}*.",
  repliedMessageNotImage: "The replied message is not an image file.",
  registeringValueImageStyle: "Registering {value}image for Style {styleId}...",
  failedDownloadImageBuffer: "Failed to download image buffer.",
  savedValueImageActive: "Saved {value}image to active style *{name}*.",
  errorSavingImageAsset: "Error saving image asset: {error}",
};

const PERIODS = ['morning', 'afternoon', 'evening'];

export default {
  name: 'setmenuimage',
  aliases: ['setimage', 'setimg'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const period = String(args?.[0] || '').toLowerCase();
    const sourceArg = args?.slice(1).join(' ').trim();
    const activeStyle = menuManager.getActiveMenu();
    const styleId = activeStyle?.id ?? 1;

    if (PERIODS.includes(period) && sourceArg) {
      const isUrl = /^https?:\/\//i.test(sourceArg);
      const resolved = path.isAbsolute(sourceArg) ? sourceArg : path.resolve(process.cwd(), sourceArg);
      if (!isUrl && (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile())) {
        return await m.reply.error(fill(TEXT.localImageDoesNot, { sourceArg: sourceArg }));
      }
      if (isUrl) {
        try { new URL(sourceArg); } catch { return await m.reply.error(TEXT.imageUrlInvalid); }
      }

      const current = imageConfig.getStyleConfig(styleId);
      imageConfig.setStyleConfig(styleId, { timeAware: { ...(current.timeAware || {}), [period]: sourceArg } });
      imageManager.clearCache(styleId);
      return await m.reply.success(fill(TEXT.setPeriodMenuImage, { period: period, name: activeStyle?.name || 'menu' }));
    }

    if (!m.quoted) {
      return await m.reply.error(fill(TEXT.replyImageUsePrefix, { prefix: p, name: activeStyle?.name || 'menu' }));
    }

    const qType = m.quoted.type;
    const msgObj = m.quoted.msg || {};
    const mimetype = msgObj.mimetype || '';
    const isImage = qType === 'imageMessage' || mimetype.startsWith('image/');
    if (!isImage) return await m.reply.error(TEXT.repliedMessageNotImage);

    await m.reply.loading(fill(TEXT.registeringValueImageStyle, { value: PERIODS.includes(period) ? `${period} ` : '', styleId: styleId }));
    try {
      const buffer = await m.quoted.download();
      if (!buffer) return await m.reply.error(TEXT.failedDownloadImageBuffer);
      await imageManager.saveRepliedImage(styleId, buffer, mimetype, PERIODS.includes(period) ? period : null);
      return await m.reply.success(fill(TEXT.savedValueImageActive, { value: PERIODS.includes(period) ? `*${period} ` : '', name: activeStyle?.name || 'menu' }));
    } catch (err) {
      console.error('Failed to save menu style image:', err);
      return await m.reply.error(fill(TEXT.errorSavingImageAsset, { error: err.message }));
    }
  }
};
