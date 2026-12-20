// Edit text here
const TEXT = {
  description: 'Set this group welcome style. Usage: .welcome1 on (styles 1, 3, 4, 5; .welcome2 for style 2)',
  on: '✅ Welcome style {style} ON for this group.',
  off: '❌ Welcome OFF for this group.',
  usage: 'Usage: {prefix}welcome{style} on/off\nThis group: style {current}, {state}',
};

export default {
  name: 'welcome1',
  aliases: ['welcome3', 'welcome4', 'welcome5'],
  category: 'group',
  description: TEXT.description,
  cooldown: 2000,
  permissions: { groupOnly: true, admin: true },
  execute: async ({ m, args, prefix, db, commandName }) => {
    const p = prefix || '.';
    const style = parseInt(String(commandName || 'welcome1').replace('welcome', ''), 10) || 1;
    const group = db.getGroup(m.from);
    const action = (args[0] || '').toLowerCase();
    if (action === 'on') {
      db.setGroup(m.from, { welcomeEnabled: true, welcomeStyle: style });
      return m.reply(TEXT.on.replace('{style}', style));
    }
    if (action === 'off') {
      db.setGroup(m.from, { welcomeEnabled: false });
      return m.reply(TEXT.off);
    }
    return m.reply(TEXT.usage
      .replace('{prefix}', p).replace('{style}', style)
      .replace('{current}', group.welcomeStyle || 'default')
      .replace('{state}', group.welcomeEnabled === false ? 'OFF' : 'ON'));
  },
};
