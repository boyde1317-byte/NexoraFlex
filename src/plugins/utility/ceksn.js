
import { createHash } from 'crypto';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Show your serial number (used by .unregister). Usage: .serial',
  message: '*SN:* {sn}',
};

export default {
  name: 'serial',
  aliases: ['sn'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m }) => {
    const sn = createHash('md5').update(m.sender).digest('hex');
    await m.reply(fill(TEXT.message, { sn }));
  },
};
