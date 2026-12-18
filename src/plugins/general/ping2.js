import { performance } from 'node:perf_hooks';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Sends the secondary image-based ping surface.',
  caption: '🏓 {botName} • PING 2\n\nResponse: {latency} ms\nMedia: fresh branded asset\nStatus: online',
};

export default {
  name: 'ping2',
  aliases: ['pingimage', 'imageping'],
  category: 'general',
  description: TEXT.description,
  cooldown: 2000,
  execute: async ({ sock, m }) => {
    const started = performance.now();
    await new Promise((resolve) => setTimeout(resolve, 10));
    const latency = (performance.now() - started).toFixed(2);
    const caption = fill(TEXT.caption, { botName: brand.name, latency });
    return sock.sendMessage(m.from, {
      image: { url: ASSET_URLS.thumbnail },
      mimetype: 'image/jpeg',
      caption,
    }, { quoted: m });
  },
};
