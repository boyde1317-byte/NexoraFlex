import { withReactionStatus } from '../../lib/cosmetics.js';
import { selectMenu, actionCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Change group settings. Options: open, close (messages), lock, unlock (info editing).',
  label: '🌐 Open',
  message: 'All members can send messages.',
  label2: '🔒 Closed',
  message2: 'Only admins can send messages.',
  label3: '🔐 Locked',
  message3: 'Only admins can edit group info.',
  label4: '🔓 Unlocked',
  message4: 'All members can edit group info.',
  text: '⚙️ *GROUP SETTINGS*\n\nSelect a setting to change:',
  footer: '{botName} • Group Settings',
  title: '⚙️ Group Settings',
  title2: 'Message Settings',
  title3: '🌐 Open Group',
  rowDescription: 'All members can send messages',
  title4: '🔒 Close Group',
  rowDescription2: 'Only admins can send messages',
  title5: 'Protection',
  title6: '🔗 Anti-Link',
  rowDescription3: 'Delete non-admin links',
  title7: '📢 Anti-Tag',
  rowDescription4: 'Stop mass-mention spam',
  title8: '🖼️ Anti-Sticker',
  rowDescription5: 'Delete non-admin stickers',
  title9: '⚡ Anti-Spam',
  rowDescription6: 'Flood control (5 msgs / 8s)',
  title10: '🤬 Anti-Word',
  rowDescription7: 'Banned-words filter',
  title11: '🗑️ Anti-Delete',
  rowDescription8: 'Snitch deleted messages',
  title12: '👁️ Anti-View-Once',
  rowDescription9: 'Auto-save view-once media',
  title13: '🌍 Anti-Foreign',
  rowDescription10: 'Country-code join filter',
  title14: '🤖 Anti-Bot',
  rowDescription11: 'STRONG bot detection + removal',
  title15: 'Info Editing',
  title16: '🔐 Lock Info',
  rowDescription12: 'Only admins can edit group info',
  title17: '🔓 Unlock Info',
  rowDescription13: 'All members can edit group info',
  title18: 'Quick Actions',
  title19: '📋 Group Info',
  rowDescription14: 'View current settings',
  title20: '🔗 Invite Link',
  rowDescription15: 'Get group invite link',
  label5: '⚙️ More Settings',
};

const SETTINGS = {
  open:    { announcement: false, label: TEXT.label,   desc: TEXT.message },
  close:   { announcement: true,  label: TEXT.label2, desc: TEXT.message2 },
  lock:    { restrict: true,      label: TEXT.label3, desc: TEXT.message3 },
  unlock:  { restrict: false,     label: TEXT.label4, desc: TEXT.message4 },
};

export default {
  name: 'groupsettings',
  aliases: ['gset', 'open', 'close', 'lock', 'unlock'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true, botAdmin: true },
  cooldown: 4000,
  execute: async ({ m, sock, args, body, prefix }) => {
    const p = prefix || '.';
    const rawCmd = body.slice(prefix.length).trim().split(/\s+/)[0].toLowerCase();
    const action = SETTINGS[rawCmd] ? rawCmd : args[0]?.toLowerCase();

    // No action — show interactive menu
    if (!action || !SETTINGS[action]) {
      return await selectMenu(sock, m.from, {
        text:   TEXT.text,
        footer: fill(TEXT.footer, { botName: brand.name }),
      }, TEXT.title, [
        { title: TEXT.title2, rows: [
          { id: `${p}open`,   title: TEXT.title3,   description: TEXT.rowDescription },
          { id: `${p}close`,  title: TEXT.title4,  description: TEXT.rowDescription2 },
        ]},
        { title: TEXT.title5, rows: [
          { id: `${p}antilink`,     title: TEXT.title6,      description: TEXT.rowDescription3 },
          { id: `${p}antitag`,      title: TEXT.title7,       description: TEXT.rowDescription4 },
          { id: `${p}antisticker`,  title: TEXT.title8,  description: TEXT.rowDescription5 },
          { id: `${p}antispam`,     title: TEXT.title9,     description: TEXT.rowDescription6 },
          { id: `${p}antiword`,     title: TEXT.title10,     description: TEXT.rowDescription7 },
          { id: `${p}antidelete`,  title: TEXT.title11,  description: TEXT.rowDescription8 },
          { id: `${p}antiviewonce`, title: TEXT.title12, description: TEXT.rowDescription9 },
          { id: `${p}antiforeign`,  title: TEXT.title13,  description: TEXT.rowDescription10 },
          { id: `${p}antibot`,      title: TEXT.title14,      description: TEXT.rowDescription11 },
        ]},
        { title: TEXT.title15, rows: [
          { id: `${p}lock`,   title: TEXT.title16,    description: TEXT.rowDescription12 },
          { id: `${p}unlock`, title: TEXT.title17,  description: TEXT.rowDescription13 },
        ]},
        { title: TEXT.title18, rows: [
          { id: `${p}groupinfo`,  title: TEXT.title19,  description: TEXT.rowDescription14 },
          { id: `${p}grouplink`,  title: TEXT.title20,  description: TEXT.rowDescription15 },
        ]},
      ], [], { quoted: m });
    }

    const setting = SETTINGS[action];

    await withReactionStatus(m, async () => {
      if ('announcement' in setting) {
        await sock.groupSettingUpdate(m.from, setting.announcement ? 'announcement' : 'not_announcement');
      }
      if ('restrict' in setting) {
        await sock.groupSettingUpdate(m.from, setting.restrict ? 'locked' : 'unlocked');
      }

      try {
        await actionCard(sock, m.from, {
          text:   `${setting.label} — ${setting.desc}`,
          footer: fill(TEXT.footer, { botName: brand.name }),
        }, [
          { label: TEXT.label5, cmd: `${p}gset` },
          { label: TEXT.title19,    cmd: `${p}groupinfo` },
        ], { quoted: m });
      } catch (_) {
        await m.reply.success(`${setting.label} — ${setting.desc}`);
      }
    });
  }
};
