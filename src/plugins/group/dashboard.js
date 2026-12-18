import { selectMenu, actionCardWithAd } from '../../lib/interactiveKit.js';
import { LANGUAGES, getChatLanguage, t } from '../../lib/i18n.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';

// Edit text here
const TEXT = {
  description: 'Group dashboard — every group feature in one menu with live on/off states. Tap a row to flip it.',
  message: 'Delete & warn non-admin links',
  message2: 'Flood/spam guard',
  message3: 'Block sticker spam',
  message4: 'Guard against mass @tags',
  message5: 'Kick other bots',
  message6: 'Recover deleted messages',
  message7: 'Restrict foreign numbers',
  message8: 'Bypass view-once media',
  message9: 'Banned-word filter',
  message10: 'Greet new members',
  message11: 'Farewell message on exit',
  title: '⚙️ Advanced Settings',
  rowDescription: 'Warn thresholds, limits, feature flags',
  title2: '📋 Group Info',
  rowDescription2: 'Members, admin list, description',
};

// Every per-group toggle, in display order.
// key = group record field · cmd = plugin that owns the toggle
const FEATURES = [
  { key: 'antilink',     cmd: 'antilink',     icon: '🔗', desc: TEXT.message },
  { key: 'antispam',     cmd: 'antispam',     icon: '🚫', desc: TEXT.message2 },
  { key: 'antisticker',  cmd: 'antisticker',  icon: '🎨', desc: TEXT.message3 },
  { key: 'antitag',      cmd: 'antitag',      icon: '🏷️', desc: TEXT.message4 },
  { key: 'antibot',      cmd: 'antibot',      icon: '🤖', desc: TEXT.message5 },
  { key: 'antidelete',   cmd: 'antidelete',   icon: '🗑️', desc: TEXT.message6 },
  { key: 'antiforeign',  cmd: 'antiforeign',  icon: '🌍', desc: TEXT.message7 },
  { key: 'antiviewonce', cmd: 'antiviewonce', icon: '👁️', desc: TEXT.message8 },
  { key: 'antiword',     cmd: 'antiword',     icon: '🔇', desc: TEXT.message9 },
  { key: 'welcome',      cmd: 'welcome',      icon: '👋', desc: TEXT.message10 },
  { key: 'goodbye',      cmd: 'goodbye',      icon: '👋', desc: TEXT.message11 },
];

export default {
  name: 'dashboard',
  aliases: ['panel', 'groupdash', 'gdash'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  cooldown: 3000,
  execute: async ({ m, sock, db, prefix, config }) => {
    const p = prefix || '.';
    const lang = getChatLanguage({ db, from: m.from, isGroup: true, config });
    const groupData = db.getGroup(m.from);

    const state = (key) => Boolean(groupData[key]);
    const onCount = FEATURES.filter(f => state(f.key)).length;

    const toggleRow = (f) => {
      const on = state(f.key);
      return {
        id: `${p}${f.cmd} ${on ? 'off' : 'on'}`,
        title: `${on ? '✅' : '❌'} ${f.icon} ${f.cmd.charAt(0).toUpperCase() + f.cmd.slice(1)}`,
        description: `${on ? t(lang, 'dash_disable') : t(lang, 'dash_enable')} — ${f.desc}`,
      };
    };

    const protectionRows = FEATURES.filter(f => !['welcome', 'goodbye'].includes(f.key)).map(toggleRow);
    const greetingRows   = FEATURES.filter(f => ['welcome', 'goodbye'].includes(f.key)).map(toggleRow);

    const currentLang = LANGUAGES[lang] || LANGUAGES.en;

    return await selectMenu(sock, m.from, {
      text: `${t(lang, 'dash_title')}\n\n${t(lang, 'dash_subtitle')}\n\n${t(lang, 'dash_status', { on: onCount, total: FEATURES.length })}`,
      footer: t(lang, 'dash_footer'),
    }, t(lang, 'dash_title'), [
      { title: `🛡️ ${t(lang, 'dash_sec_protection')}`, rows: protectionRows },
      { title: `✨ ${t(lang, 'dash_sec_greetings')}`,   rows: greetingRows },
      { title: `💬 ${t(lang, 'dash_sec_chat')}`, rows: [
        {
          id: `${p}language`,
          title: `${t(lang, 'dash_language_row')} — ${currentLang.flag} ${currentLang.name}`,
          description: t(lang, 'dash_lang_desc', { current: currentLang.name }),
        },
        { id: `${p}groupsettings`, title: TEXT.title, description: TEXT.rowDescription },
        { id: `${p}groupinfo`,     title: TEXT.title2,          description: TEXT.rowDescription2 },
      ]},
    ]);
  },
};
