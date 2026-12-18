import { actionCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Unmutes the group so all participants can send messages.',
  text: '🔔 Group unmuted. All participants can send messages now.',
  footer: 'Tap below to re-mute',
  label: '🔇 Mute Group',
  message: 'Group unmuted. All participants can send messages now.',
  failed: 'Failed to unmute group: {error}',
};

export default {
  name: 'unmute',
  aliases: ['opengroup'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true, botAdmin: true },
  cooldown: 5000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    try {
      await sock.groupSettingUpdate(m.from, 'not_announcement');
      try {
        await actionCard(sock, m.from, {
          text:   TEXT.text,
          footer: TEXT.footer,
        }, [
          { label: TEXT.label, cmd: `${p}mute` },
        ], { quoted: m });
      } catch (_) {
        await m.reply.success(TEXT.message);
      }
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
