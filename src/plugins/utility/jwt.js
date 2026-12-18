import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Decodes a JSON Web Token (JWT) payload.',
  usage: 'Usage: `{prefix}jwt <token>` or reply to a token.',
  message: 'JWT DECODER',
  error: 'Not a valid JWT format.',
  message2: '⚠️ *Note: Signature is NOT verified. Do not trust untrusted tokens.*\n\n🔓 *JWT DECODER*\n\n*HEADER:*\n```json\n{value}\n```\n\n*PAYLOAD:*\n```json\n{value2}\n```',
  footer: '{botName} • JWT',
  label: '📋 Copy Payload JSON',
  failed: 'Failed to decode JWT: {error}',
};

export default {
  name: 'jwt',
  aliases: ['jwtdecode'],
  category: 'developer',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args, prefix }) => {
    let token = args.join(' ').trim();
    if (m.quoted && !token) {
      token = m.quoted.text;
    }
    
    if (!token) {
      return await m.reply.info(fill(TEXT.usage, { prefix }), TEXT.message);
    }

    try {
      const parts = token.split('.');
      if (parts.length !== 3) throw new Error(TEXT.error);
      
      const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf-8'));
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8'));
      
      const text = fill(TEXT.message2, { value: JSON.stringify(header, null, 2), value2: JSON.stringify(payload, null, 2) });

      await copyResultCard(sock, m.from, {
        text,
        footer: fill(TEXT.footer, { botName: brand.name }),
        copyLabel: TEXT.label,
        copyValue: JSON.stringify(payload, null, 2)
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
