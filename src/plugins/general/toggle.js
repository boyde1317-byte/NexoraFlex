import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Enable or disable a feature (welcome, autoread, and more).',
  list: '*List of options you can set:*\n\n*For Users:*\n- autolevelup\n\n*For Group Admins:*\n- welcome\n- detect\n- antidelete\n{ownerSection}\n*Usage examples:*\n- {prefix}enable welcome\n- {prefix}disable welcome\n- {prefix}toggle welcome off',
  ownerSection: '\n*For the Bot Owner:*\n- autoread\n- public\n- anticall\n- gconly\n',
  ownerOnly: '❌ Only the bot owner can toggle this feature.',
  groupOnly: '❌ This feature can only be toggled inside a group.',
  adminOnly: '❌ Only group admins can toggle this feature.',
  scopeBot: 'for the bot',
  scopeYou: 'for you',
  scopeChat: 'for this chat',
  enabled: 'enabled',
  disabled: 'disabled',
  done: '*{feature}* has been *{state}* {scope}',
};

const ENABLE_WORDS = new Set(['enable', 'on', 'true', '1']);
const DISABLE_WORDS = new Set(['disable', 'off', 'false', '0']);

const GROUP_FEATURES = new Set(['welcome', 'detect', 'antidelete', 'delete']);
const USER_FEATURES = new Set(['autolevelup']);
const OWNER_FEATURES = new Set(['autoread', 'public', 'gconly', 'grouponly', 'anticall']);

function normalizeFeature(type) {
  if (type === 'delete') return 'antidelete';
  if (type === 'grouponly') return 'gconly';
  return type;
}

export default {
  name: 'toggle',
  aliases: ['enable', 'disable', 'on', 'off'],
  category: 'general',
  description: TEXT.description,
  cooldown: 2000,
  execute: async ({ m, args, prefix, resolvedName, isOwner, db, sock }) => {
    const p = prefix || '.';
    const invoked = String(resolvedName || 'toggle').toLowerCase();

    let type = (args[0] || '').toLowerCase();
    let want;
    if (invoked === 'toggle') {
      const word = (args[1] || '').toLowerCase();
      if (ENABLE_WORDS.has(word)) want = true;
      else if (DISABLE_WORDS.has(word)) want = false;
    } else if (ENABLE_WORDS.has(invoked)) {
      want = true;
    } else if (DISABLE_WORDS.has(invoked)) {
      want = false;
    }

    type = normalizeFeature(type);

    const listReply = () => m.reply(fill(TEXT.list, {
      ownerSection: isOwner ? TEXT.ownerSection : '', prefix: p,
    }));

    if (!type || (!GROUP_FEATURES.has(type) && !USER_FEATURES.has(type) && !OWNER_FEATURES.has(type))) {
      return listReply();
    }

    const isGroupFeature = GROUP_FEATURES.has(type);
    const isUserFeature = USER_FEATURES.has(type);
    const isOwnerFeature = OWNER_FEATURES.has(type);

    if (isOwnerFeature && !isOwner) {
      return m.reply(TEXT.ownerOnly);
    }
    if (isGroupFeature) {
      if (!m.isGroup) return m.reply(TEXT.groupOnly);
      const senderIsAdmin = await m.isAdmin();
      if (!senderIsAdmin && !isOwner) {
        return m.reply(TEXT.adminOnly);
      }
    }

    const readCurrent = () => {
      if (isGroupFeature) return !!db.getGroup(m.from)[type];
      if (isUserFeature) return !!db.getUser(m.sender).autolevelup;
      const settings = db.getSettings();
      if (type === 'autoread') return db.getSessionSettings(sock).autoRead ?? false;
      if (type === 'public') return db.getSessionSettings(sock).publicMode ?? true;
      if (type === 'gconly') return !!db.getSessionSettings(sock).gconly;
      if (type === 'anticall') return !!db.getSessionSettings(sock).anticall;
      return false;
    };
    const isEnable = want !== undefined ? want : !readCurrent();

    if (isGroupFeature) {
      db.setGroup(m.from, { [type]: isEnable });
    } else if (isUserFeature) {
      db.setUser(m.sender, { autolevelup: isEnable });
    } else if (type === 'autoread') {
      db.setSessionSettings(sock, { autoRead: isEnable });
    } else if (type === 'public') {
      db.setSessionSettings(sock, { publicMode: isEnable });
    } else if (type === 'gconly') {
      db.setSessionSettings(sock, { gconly: isEnable });
    } else if (type === 'anticall') {
      db.setSessionSettings(sock, { anticall: isEnable });
    }

    const scope = isOwnerFeature ? TEXT.scopeBot : isUserFeature ? TEXT.scopeYou : TEXT.scopeChat;
    return m.reply(fill(TEXT.done, { feature: type, state: isEnable ? TEXT.enabled : TEXT.disabled, scope }));
  },
};
