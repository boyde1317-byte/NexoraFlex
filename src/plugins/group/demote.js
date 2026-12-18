import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { actionCard } from '../../lib/interactiveKit.js';
import { config } from '../../../config/index.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Demotes a group admin back to regular participant.',
  replyHint: 'Please reply to a message, @mention a user, or supply their number to demote.',
  failed: 'Cannot modify the bot owner\'s admin status.',
  text: '⬇️ *{value}* is back to being a regular member. No more admin powers.',
  footer: '{botName} • Demoted',
  label: '⬆️ Promote Again',
  label2: '🚫 Remove Member',
  label3: '📋 Group Info',
  message: '✅ *@{user}* has been demoted. Back to regular.',
};

export default {
  name: 'demote',
  aliases: ['unadmin', 'dm'],
  category: 'group',
  description: TEXT.description,
  permissions: {
    groupOnly: true,
    admin: true,
    botAdmin: true
  },
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    let target = '';

    if (m.quoted?.sender) {
      target = m.quoted.sender;
    } else if (m.msg?.contextInfo?.mentionedJid?.length) {
      target = m.msg.contextInfo.mentionedJid[0];
    } else if (args[0]) {
      const cleanNum = args[0].replace(/[^0-9]/g, '');
      if (cleanNum) target = `${cleanNum}@s.whatsapp.net`;
    }

    if (!target) {
      return await m.reply.error(
        TEXT.replyHint
      );
    }

    const targetId = await resolveDisplayIdentity(sock, target, m.from);
    const targetNumber = targetId.number || '';

    if (config.owner.includes(targetNumber)) {
      return await m.reply.error(TEXT.failed);
    }

    await withReactionStatus(m, async () => {
      await sock.groupParticipantsUpdate(m.from, [target], 'demote');

      try {
        return await actionCard(sock, m.from, {
          text:   fill(TEXT.text, { value: targetNumber ? '@' + targetNumber : targetId.label }),
          footer: fill(TEXT.footer, { botName: brand.name }),
        }, [
          { label: TEXT.label,     cmd: `${p}promote @${targetNumber}` },
          { label: TEXT.label2,     cmd: `${p}kick` },
          { label: TEXT.label3,         cmd: `${p}groupinfo` },
        ], { quoted: m, mentions: [target] });
      } catch (_) {
        await m.reply(fill(TEXT.message, { user: targetNumber }), {
          mentions: [target]
        });
      }
    });
  }
};
