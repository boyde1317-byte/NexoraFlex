import { setBadge, badgeState } from '../../lib/badgeRealtime.js';

// Edit text here
const TEXT = {
  description: 'Sticker badge reaction on every message. Usage: reply a sticker with .badgerealtime set, then .badgerealtime on/off',
  on: '✅ Badge realtime ON',
  off: '❌ Badge realtime OFF',
  set: '✅ Badge sticker saved. Turn on with .badgerealtime on',
  noSticker: 'Reply to a sticker with .badgerealtime set first.',
  usage: 'Usage: .badgerealtime set (reply sticker) / on / off\nStatus: {state}, sticker: {sticker}',
};

export default {
  name: 'badgerealtime',
  aliases: ['autobadge'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, args }) => {
    const action = (args[0] || '').toLowerCase();
    if (action === 'set') {
      const target = m.quoted?.type === 'stickerMessage' ? m.quoted
        : m.type === 'stickerMessage' ? m : null;
      if (!target) return m.reply(TEXT.noSticker);
      const buffer = await target.download().catch(() => null);
      if (!buffer) return m.reply(TEXT.noSticker);
      setBadge(undefined, buffer);
      return m.reply(TEXT.set);
    }
    if (action === 'on') { setBadge(true); return m.reply(TEXT.on); }
    if (action === 'off') { setBadge(false); return m.reply(TEXT.off); }
    const s = badgeState();
    return m.reply(TEXT.usage
      .replace('{state}', s.enabled ? 'ON' : 'OFF')
      .replace('{sticker}', s.hasSticker ? 'saved' : 'none'));
  },
};
