import fs from 'node:fs';
import path from 'node:path';

const DB_PATH = path.join(process.cwd(), 'database', 'images.json');

const defaultStyleConfig = () => ({ images: [], currentIndex: 0, timeAware: {} });

const ensureDatabaseAndDirs = () => {
  const dbDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const baseFolders = [
    './media/images/menu/menu1', './media/images/menu/menu2',
    './media/images/menu/menu3', './media/images/menu/menu4',
    './media/images/menu/menu5', './media/images/menu/menu6',
    './media/images/menu/menu7', './media/images/menu/menu8',
    './media/images/menu/menu9', './media/images/menu/menu10',
    './media/images/menu/menu11', './media/images/menu/menu12',
    './media/images/commands', './media/images/profile',
    './media/images/banners', './media/thumbnails'
  ];

  baseFolders.forEach(folder => {
    const fullPath = path.join(process.cwd(), folder);
    if (!fs.existsSync(fullPath)) fs.mkdirSync(fullPath, { recursive: true });
  });

  const defaultConfig = {
    menu: {
      style: '1',
      mode: 'random',
      ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`menu${i + 1}`, defaultStyleConfig()]))
    }
  };

  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(`${DB_PATH}.tmp`, JSON.stringify(defaultConfig, null, 2), 'utf-8');
    fs.renameSync(`${DB_PATH}.tmp`, DB_PATH);
    return;
  }

  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    if (!raw.trim()) {
      fs.writeFileSync(`${DB_PATH}.tmp`, JSON.stringify(defaultConfig, null, 2), 'utf-8');
      fs.renameSync(`${DB_PATH}.tmp`, DB_PATH);
    } else {
      JSON.parse(raw);
    }
  } catch (err) {
    console.error('[IMAGE CONFIG] Corrupt config detected, resetting to defaults:', err.message);
    fs.writeFileSync(`${DB_PATH}.tmp`, JSON.stringify(defaultConfig, null, 2), 'utf-8');
    fs.renameSync(`${DB_PATH}.tmp`, DB_PATH);
  }
};

ensureDatabaseAndDirs();

export const imageConfig = {
  load() {
    try {
      ensureDatabaseAndDirs();
      return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
    } catch (err) {
      console.error('[IMAGE CONFIG] Failed to load config:', err);
      return { menu: { style: '1', mode: 'random' } };
    }
  },

  save(configData) {
    try {
      ensureDatabaseAndDirs();
      fs.writeFileSync(`${DB_PATH}.tmp`, JSON.stringify(configData, null, 2), 'utf-8');
      fs.renameSync(`${DB_PATH}.tmp`, DB_PATH);
      return true;
    } catch (err) {
      console.error('[IMAGE CONFIG] Failed to save config:', err);
      return false;
    }
  },

  getMenuMode() {
    return this.load().menu?.mode || 'random';
  },

  setMenuMode(mode) {
    const data = this.load();
    if (!data.menu) data.menu = {};
    data.menu.mode = mode;
    this.save(data);
  },

  getStyleConfig(styleId) {
    const data = this.load();
    const key = `menu${styleId}`;
    if (!data.menu) data.menu = {};
    if (!data.menu[key]) data.menu[key] = defaultStyleConfig();
    return { ...defaultStyleConfig(), ...data.menu[key], timeAware: { ...(data.menu[key].timeAware || {}) } };
  },

  setStyleConfig(styleId, updates) {
    const data = this.load();
    const key = `menu${styleId}`;
    if (!data.menu) data.menu = {};
    data.menu[key] = {
      ...defaultStyleConfig(),
      ...(data.menu[key] || {}),
      ...updates,
      timeAware: { ...(data.menu[key]?.timeAware || {}), ...(updates.timeAware || {}) }
    };
    this.save(data);
  }
};

export default imageConfig;
