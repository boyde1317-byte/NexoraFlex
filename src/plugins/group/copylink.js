import { copyResultCard } from '../../lib/interactiveKit.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Get the current group\'s invite link with a copy button.',
  text: '🔗 *Group Invite Link*\n\n{link}',
  label: '📋 Copy Link',
  footer: '{botName}',
  text2: '🔄 Revoke Link',
  failed: 'Could not fetch the invite link: {error}',
};

export default {
  name: 'copylink',
  aliases: ['gcl'],
  category: 'group',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { admin: true },
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';

    if (!m.isGroup) {
      return await m.reply.error(strings.permissions.groupOnly);
    }

    try {
      const code = await sock.groupInviteCode(m.from);
      const link = `https://chat.whatsapp.com/${code}`;

      await copyResultCard(sock, m.from, {
        text:       fill(TEXT.text, { link }),
        copyLabel:  TEXT.label,
        copyValue:  link,
        footer:     fill(TEXT.footer, { botName: brand.name }),
        extraButtons: [
          { text: TEXT.text2, id: `${p}revoke` },
        ],
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { error: err.message }));
    }
  }
};
