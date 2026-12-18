import crypto from 'crypto';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Generates random UUID(s). Usage: .uuid [count] — up to 10 at once.',
  message: '🆔 *UUID GENERATOR*\n\n*{value}*',
  message2: '🆔 *UUID GENERATOR* — {length} IDs\n\n{value}',
  footer: '{botName} • UUID',
  label: '📋 Copy UUID',
  label2: '📋 Copy All UUIDs',
};

export default {
  name: 'uuid',
  aliases: ['guid'],
  category: 'developer',
  description: TEXT.description,
  cooldown: 2000,
  execute: async ({ m, sock, args }) => {
    const count = Math.min(parseInt(args[0]) || 1, 10);
    const uuids = Array.from({ length: count }, () => crypto.randomUUID());
    const display = uuids.length === 1
      ? fill(TEXT.message, { value: uuids[0] })
      : fill(TEXT.message2, { length: uuids.length, value: uuids.map((u, i) => `${i + 1}. \`${u}\``).join('\n') });

    await copyResultCard(sock, m.from, {
      text: display,
      footer: fill(TEXT.footer, { botName: brand.name }),
      copyLabel: count === 1 ? TEXT.label : TEXT.label2,
      copyValue: uuids.join('\n')
    }, { quoted: m });
  }
};
