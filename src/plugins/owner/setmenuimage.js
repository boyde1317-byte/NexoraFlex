import fs from 'node:fs';
import path from 'node:path';
import { menuManager } from '../../menu/manager.js';
import { imageManager } from '../../images/imageManager.js';
import { imageConfig } from '../../images/imageConfig.js';

const PERIODS = ['morning', 'afternoon', 'evening'];

export default {
  name: 'setmenuimage',
  aliases: ['setimage', 'setimg'],
  category: 'owner',
  description: 'Saves a menu image, or sets a morning/afternoon/evening image from a URL or local path.',
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const period = String(args?.[0] || '').toLowerCase();
    const sourceArg = args?.slice(1).join(' ').trim();
    const activeStyle = menuManager.getActiveMenu();
    const styleId = activeStyle.id;

    if (PERIODS.includes(period) && sourceArg) {
      const isUrl = /^https?:\/\//i.test(sourceArg);
      const resolved = path.isAbsolute(sourceArg) ? sourceArg : path.resolve(process.cwd(), sourceArg);
      if (!isUrl && (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile())) {
        return await m.reply.error(`Local image does not exist: \`${sourceArg}\``);
      }
      if (isUrl) {
        try { new URL(sourceArg); } catch { return await m.reply.error('That image URL is invalid.'); }
      }

      const current = imageConfig.getStyleConfig(styleId);
      imageConfig.setStyleConfig(styleId, { timeAware: { ...(current.timeAware || {}), [period]: sourceArg } });
      imageManager.clearCache(styleId);
      return await m.reply.success(`Set the *${period}* menu image for *${activeStyle.name}*.`);
    }

    if (!m.quoted) {
      return await m.reply.error(`Reply to an image, or use \`${p}setmenuimage <morning|afternoon|evening> <url-or-local-path>\` for *${activeStyle.name}*.`);
    }

    const qType = m.quoted.type;
    const msgObj = m.quoted.msg || {};
    const mimetype = msgObj.mimetype || '';
    const isImage = qType === 'imageMessage' || mimetype.startsWith('image/');
    if (!isImage) return await m.reply.error('The replied message is not an image file.');

    await m.reply.loading(`Registering ${PERIODS.includes(period) ? `${period} ` : ''}image for Style ${styleId}...`);
    try {
      const buffer = await m.quoted.download();
      if (!buffer) return await m.reply.error('Failed to download image buffer.');
      await imageManager.saveRepliedImage(styleId, buffer, mimetype, PERIODS.includes(period) ? period : null);
      return await m.reply.success(`Saved ${PERIODS.includes(period) ? `*${period} ` : ''}image to active style *${activeStyle.name}*.`);
    } catch (err) {
      console.error('Failed to save menu style image:', err);
      return await m.reply.error(`Error saving image asset: ${err.message}`);
    }
  }
};
