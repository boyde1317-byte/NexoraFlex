import { createHash } from 'crypto';


// Edit text here
const TEXT = {
  description: 'Remove your registration. Usage: unregister <serial number> (see the serial command)',
  emptySerial: 'Serial number is empty — get yours with the serial command.',
  wrongSerial: 'Serial number is wrong.',
  done: 'You are unregistered.',
};

export default {
  name: 'unregister',
  aliases: ['unreg'],
  category: 'general',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, args, db }) => {
    if (!args[0]) return m.reply.error(TEXT.emptySerial);
    const user = db.getUser(m.sender);
    const sn = createHash('md5').update(m.sender).digest('hex');
    if (args[0] !== sn) return m.reply.error(TEXT.wrongSerial);
    user.registered = false;
    db.save();
    await m.reply.success(TEXT.done);
  },
};
