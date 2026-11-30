import fs from 'node:fs';
import path from 'node:path';
import { imageConfig } from './imageConfig.js';
import { imageSelector } from './imageSelector.js';
import { imageBuilder } from './imageBuilder.js';
import { assetManager } from '../assets/assetManager.js';

const imageCache = new Map();

export const imageManager = {
  async getMenuThumbnail(styleId) {
    try {
      const img = await this.getMenuImage(styleId);
      return img?.thumbBuffer || null;
    } catch {
      return null;
    }
  },

  clearCache(styleId = null) {
    if (styleId) {
      const keysToRemove = Array.from(imageCache.keys()).filter(key => key.startsWith(`menu_${styleId}_`));
      keysToRemove.forEach(key => imageCache.delete(key));
    } else {
      imageCache.clear();
    }
  },

  async getMenuImage(styleId) {
    try {
      const source = imageSelector.selectImage(styleId);
      const cacheKey = `menu_${styleId}_${source}`;
      if (imageCache.has(cacheKey)) return imageCache.get(cacheKey);

      let loaded;
      if (/^https?:\/\//i.test(source)) {
        console.log(`[IMAGE MANAGER] Loading remote image for style ${styleId}: ${source}`);
        loaded = await imageBuilder.loadUrl(source);
      } else {
        console.log(`[IMAGE MANAGER] Loading local image for style ${styleId}: ${source}`);
        loaded = await imageBuilder.loadLocal(source);
      }

      const payload = {
        buffer: loaded.buffer,
        mimetype: loaded.mimetype,
        thumbnail: imageBuilder.getMockThumbnail(),
        thumbBuffer: await imageBuilder.toJpegThumbnail(loaded.buffer),
        source
      };

      if (imageCache.size > 30) imageCache.delete(imageCache.keys().next().value);
      imageCache.set(cacheKey, payload);
      return payload;
    } catch (err) {
      console.error(`[IMAGE MANAGER] Failed to load image for style ${styleId}:`, err.message || err);
      return { buffer: null, mimetype: 'image/jpeg', thumbnail: imageBuilder.getMockThumbnail(), source: 'fallback' };
    }
  },

  async saveRepliedImage(styleId, buffer, originalMimetype, period = null) {
    const isPng = originalMimetype.includes('png');
    const isWebp = originalMimetype.includes('webp');
    const ext = isPng ? '.png' : (isWebp ? '.webp' : '.jpg');
    const safePeriod = ['morning', 'afternoon', 'evening'].includes(String(period).toLowerCase())
      ? String(period).toLowerCase()
      : null;
    const filename = safePeriod ? `${safePeriod}${ext}` : `img_${Date.now()}${ext}`;
    const relativePath = `./media/images/menu/menu${styleId}/${filename}`;
    const absolutePath = path.join(process.cwd(), 'media', 'images', 'menu', `menu${styleId}`, filename);

    const dir = path.dirname(absolutePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(absolutePath, buffer);

    // A period-specific upload belongs only to that period. Registering it as
    // the legacy asset would make a morning upload replace the evening/default
    // image for built-in styles 1-4.
    if (!safePeriod) assetManager.registerManualAsset(`menu${styleId}`, relativePath);
    const styleConf = imageConfig.getStyleConfig(styleId);
    const updatedImages = Array.from(new Set([...(styleConf.images || []), relativePath]));
    const timeAware = safePeriod
      ? { ...(styleConf.timeAware || {}), [safePeriod]: relativePath }
      : (styleConf.timeAware || {});
    imageConfig.setStyleConfig(styleId, { images: updatedImages, timeAware });
    this.clearCache(styleId);
    return relativePath;
  }
};

export default imageManager;
