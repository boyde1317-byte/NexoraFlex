// Edit text here
const TEXT = {
  description: 'Set this group goodbye style. Usage: .goodbye1 on (styles 1-5)',
  on: '✅ Goodbye style {style} ON for this group.',
  off: '❌ Goodbye OFF for this group.',
  usage: 'Usage: {prefix}goodbye{style} on/off\nThis group: style {current}, {state}',
};

export default {
  name: 'goodbye1',
  aliases: ['goodbye2', 'goodbye3', 'goodbye4', 'goodbye5'],
  category: 'group',
  description: TEXT.description,
  cooldown: 2000,
  permissions: { groupOnly: true, admin: true },
  execute: async ({ m, args, prefix, db, commandName }) => {
    const p = prefix || '.';
    const style = parseInt(String(commandName || 'goodbye1').replace('goodbye', ''), 10) || 1;
    const group = db.getGroup(m.from);
    const action = (args[0] || '').toLowerCase();
    if (action === 'on') {
      db.setGroup(m.from, { goodbyeEnabled: true, goodbyeStyle: style });
      return m.reply(TEXT.on.replace('{style}', style));
    }
    if (action === 'off') {
      db.setGroup(m.from, { goodbyeEnabled: false });
      return m.reply(TEXT.off);
    }
    return m.reply(TEXT.usage
      .replace('{prefix}', p).replace('{style}', style)
      .replace('{current}', group.goodbyeStyle || 'default')
      .replace('{state}', group.goodbyeEnabled === false ? 'OFF' : 'ON'));
  },
};
