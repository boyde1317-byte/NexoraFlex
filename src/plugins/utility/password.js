import crypto from 'crypto';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Generates a secure random password.',
  error: 'Length must be between {min} and {max} characters.',
  message2: '💪 Strong',
  message3: '✅ Good',
  message4: '⚠️ Fair — consider a longer password',
  text: '🔑 *SECURE PASSWORD*\n\nLength: {length} • Strength: {strength}\n\n*{password}*',
  footer: '{botName} • Password Gen',
  label: '📋 Copy Password',
};

export default {
  name: 'password',
  aliases: ['genpass', 'pwgen'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock, args }) => {
    const length = parseInt(args[0]) || 16;
    if (length < 8 || length > 128) {
      return await m.reply.error(fill(TEXT.error, { min: 8, max: 128 }));
    }
    
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+~`|}{[]:;?><,./-=';
    let password = '';
    const randomBytes = crypto.randomBytes(length);
    for (let i = 0; i < length; i++) {
      password += chars[randomBytes[i] % chars.length];
    }
    
    // Simple strength meter
    const hasUpper = /[A-Z]/.test(password);
    const hasLower = /[a-z]/.test(password);
    const hasDigit = /[0-9]/.test(password);
    const hasSpecial = /[^A-Za-z0-9]/.test(password);
    const variety = [hasUpper, hasLower, hasDigit, hasSpecial].filter(Boolean).length;
    const strength = length >= 16 && variety === 4 ? TEXT.message2
      : length >= 12 && variety >= 3 ? TEXT.message3
      : TEXT.message4;

    await copyResultCard(sock, m.from, {
      text: fill(TEXT.text, { length, strength, password }),
      footer: fill(TEXT.footer, { botName: brand.name }),
      copyLabel: TEXT.label,
      copyValue: password
    }, { quoted: m });
  }
};
