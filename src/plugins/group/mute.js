import { actionCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Mutes the group so only admins can send messages.',
  text: '🔇 Group muted. Only admins can talk now. Silence is golden. 🤫',
  footer: '{botName} • Muted',
  label: '🔔 Unmute Group',
  message: '🔇 Group muted. Only admins can send messages now.',
  failed: 'Failed to mute group: {error}',
};

export default {
  name: 'mute',
  aliases: ['closegroup'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true, botAdmin: true },
  cooldown: 5000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    try {
      await sock.groupSettingUpdate(m.from, 'announcement');
      try {
        await actionCard(sock, m.from, {
          text:   TEXT.text,
          footer: fill(TEXT.footer, { botName: brand.name }),
        }, [
          { label: TEXT.label, cmd: `${p}unmute` },
        ], { quoted: m });
      } catch (_) {
        await m.reply.success(TEXT.message);
      }
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
