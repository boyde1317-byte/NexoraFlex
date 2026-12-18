import crypto from 'crypto';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Generates a hash for the given text.',
  usage: 'Usage: `{prefix}hash <text>` or reply to a message.',
  message: 'HASH GENERATOR',
  result: '🔐 *HASH GENERATOR*\n\nInput: `{text}`\n\n*MD5:*\n{md5}\n\n*SHA1:*\n{sha1}\n\n*SHA256:*\n{sha256}',
  footer: '{botName} • Hash',
  label: '📋 Copy SHA256',
};

export default {
  name: 'hash',
  aliases: ['md5', 'sha1', 'sha256'],
  category: 'developer',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args, prefix }) => {
    let text = args.join(' ').trim();
    if (m.quoted && !text) {
      text = m.quoted.text;
    }
    
    if (!text) {
      return await m.reply.info(fill(TEXT.usage, { prefix }), TEXT.message);
    }

    const md5 = crypto.createHash('md5').update(text).digest('hex');
    const sha1 = crypto.createHash('sha1').update(text).digest('hex');
    const sha256 = crypto.createHash('sha256').update(text).digest('hex');

    const resultText = fill(TEXT.result, { text: text.length > 60 ? text.slice(0, 57) + '...' : text, md5, sha1, sha256 });

    await copyResultCard(sock, m.from, {
      text: resultText,
      footer: fill(TEXT.footer, { botName: brand.name }),
      copyLabel: TEXT.label,
      copyValue: sha256
    }, { quoted: m });
  }
};
