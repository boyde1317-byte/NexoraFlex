import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Toggle auto-read globally or for this chat. Usage: .autoread here on | .autoread here off | .autoread here reset",
  autoReadResetChat: "👁️ *Auto-read reset for this chat* — it now follows the global setting.",
  autoReadStateChat: "👁️ *Auto-read {state} for this chat* — this chat now overrides the global setting.",
  globalAutoReadChats: "👁️ *Global auto-read ON* — chats without a specific override will be marked as read.\nUse `.autoread here off` to disable it only here.",
  globalAutoReadOff: "👁️ *Global auto-read OFF* — chats without a specific override will stay unread.\nUse `.autoread here on` to enable it only here.",
};

const ENABLE_WORDS = new Set(['enable', 'on', 'true', '1']);
const DISABLE_WORDS = new Set(['disable', 'off', 'false', '0']);

export default {
  name: 'autoread',
  aliases: ['bluetick'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 2000,
  permissions: { owner: true },
  execute: async ({ m, args, db, sock }) => {
    const scope = (args[0] || '').toLowerCase();
    const isChatScope = scope === 'here' || scope === 'chat' || scope === 'current';
    const word = (isChatScope ? args[1] : args[0] || '').toLowerCase();
    let want;
    if (ENABLE_WORDS.has(word)) want = true;
    else if (DISABLE_WORDS.has(word)) want = false;
    const settings = db.getSessionSettings(sock);
    const overrides = settings.autoReadChats && typeof settings.autoReadChats === 'object'
      ? { ...settings.autoReadChats }
      : {};
    if (isChatScope && ['reset', 'default', 'global'].includes(word)) {
      delete overrides[m.from];
      db.setSessionSettings(sock, { autoReadChats: overrides });
      return m.reply(TEXT.autoReadResetChat);
    }
    const current = isChatScope
      ? (Object.prototype.hasOwnProperty.call(overrides, m.from)
        ? overrides[m.from]
        : (settings.autoRead ?? true))
      : (settings.autoRead ?? true);
    const enable = want !== undefined ? want : !current;
    if (isChatScope) {
      overrides[m.from] = enable;
      db.setSessionSettings(sock, { autoReadChats: overrides });
      return m.reply(fill(TEXT.autoReadStateChat, { state: enable ? 'ON' : 'OFF' }));
    }

    db.setSessionSettings(sock, { autoRead: enable });
    if (enable) {
      return m.reply(TEXT.globalAutoReadChats);
    }
    return m.reply(TEXT.globalAutoReadOff);
  },
};
