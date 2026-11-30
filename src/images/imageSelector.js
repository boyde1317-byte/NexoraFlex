import fs from 'node:fs';
import path from 'node:path';
import { imageConfig } from './imageConfig.js';
import { assetManager } from '../assets/assetManager.js';

const FALLBACK_IMAGE_PATH = 'https://cdn.jsdelivr.net/gh/boyde1317-byte/NexoraFlex@main/media/brand/nexora-banner.jpg';
const TIME_PERIODS = ['morning', 'afternoon', 'evening'];
const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'];

/** Morning 05:00-11:59, afternoon 12:00-17:59, evening 18:00-04:59. */
export function getMenuTimePeriod(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

export const imageSelector = {
  discoverLocalImages(styleId) {
    const dirPath = path.join(process.cwd(), 'media', 'images', 'menu', `menu${styleId}`);
    try {
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
        return [];
      }
      return fs.readdirSync(dirPath)
        .filter(file => IMAGE_EXTENSIONS.includes(path.extname(file).toLowerCase()))
        .map(file => `./media/images/menu/menu${styleId}/${file}`);
    } catch (err) {
      console.error(`[IMAGE SELECTOR] Directory discovery failed for menu${styleId}:`, err);
      return [];
    }
  },

  discoverTimeImages(styleId) {
    const dirPath = path.join(process.cwd(), 'media', 'images', 'menu', `menu${styleId}`);
    try {
      if (!fs.existsSync(dirPath)) return {};
      const files = fs.readdirSync(dirPath)
        .filter(file => IMAGE_EXTENSIONS.includes(path.extname(file).toLowerCase()))
        .sort((a, b) => a.localeCompare(b));
      const result = {};
      for (const period of TIME_PERIODS) {
        const match = files.find(file => {
          const stem = path.basename(file, path.extname(file)).toLowerCase();
          return stem === period || stem.startsWith(`${period}-`) || stem.startsWith(`${period}_`);
        });
        if (match) result[period] = `./media/images/menu/menu${styleId}/${match}`;
      }
      return result;
    } catch (err) {
      console.error(`[IMAGE SELECTOR] Time image discovery failed for menu${styleId}:`, err);
      return {};
    }
  },

  isUsableSource(source) {
    if (typeof source !== 'string' || !source.trim()) return false;
    if (/^https?:\/\//i.test(source)) return true;
    const resolved = path.isAbsolute(source) ? source : path.resolve(process.cwd(), source);
    try {
      return fs.existsSync(resolved) && fs.statSync(resolved).isFile();
    } catch {
      return false;
    }
  },

  selectTimeImage(styleId, period = getMenuTimePeriod(), fallback = null) {
    const styleConf = imageConfig.getStyleConfig(styleId);
    const configured = styleConf.timeAware?.[period];
    if (this.isUsableSource(configured)) return configured;

    const discovered = this.discoverTimeImages(styleId);
    if (this.isUsableSource(discovered[period])) return discovered[period];

    // Evening is the canonical current-image slot. Use it whenever a
    // morning/afternoon image has not been configured.
    if (period !== 'evening') {
      const eveningConfigured = styleConf.timeAware?.evening;
      if (this.isUsableSource(eveningConfigured)) return eveningConfigured;
      if (this.isUsableSource(discovered.evening)) return discovered.evening;
    }
    return fallback;
  },

  selectImage(styleId) {
    const mode = imageConfig.getMenuMode();
    const styleConf = imageConfig.getStyleConfig(styleId);
    const builtIn = [1, 2, 3, 4].includes(Number(styleId));
    const defaultSource = builtIn ? assetManager.getAsset(`menu${styleId}`) : null;

    const configuredForPeriod = styleConf.timeAware?.[getMenuTimePeriod()];
    if (this.isUsableSource(configuredForPeriod)) return configuredForPeriod;

    const configuredFallback = this.selectTimeImage(styleId, getMenuTimePeriod());
    if (configuredFallback) return configuredFallback;

    // Built-in styles keep their existing asset as the evening/default image,
    // while still accepting time-aware local files or configured URLs.
    if (defaultSource) return this.selectTimeImage(styleId, getMenuTimePeriod(), defaultSource) || defaultSource;

    const diskImages = this.discoverLocalImages(styleId);
    const allImages = Array.from(new Set([...(styleConf.images || []), ...diskImages]));

    if (allImages.length !== (styleConf.images || []).length) {
      imageConfig.setStyleConfig(styleId, { images: allImages });
    }
    if (allImages.length === 0) return FALLBACK_IMAGE_PATH;

    let normalSource;
    if (mode === 'static') {
      normalSource = allImages[0];
    } else if (mode === 'random') {
      normalSource = allImages[Math.floor(Math.random() * allImages.length)];
    } else if (mode === 'rotate') {
      let nextIndex = styleConf.currentIndex || 0;
      if (nextIndex >= allImages.length) nextIndex = 0;
      normalSource = allImages[nextIndex];
      imageConfig.setStyleConfig(styleId, { currentIndex: (nextIndex + 1) % allImages.length });
    }

    return this.selectTimeImage(styleId, getMenuTimePeriod(), normalSource) || normalSource || FALLBACK_IMAGE_PATH;
  }
};

export default imageSelector;
