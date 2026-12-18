import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { actionCard } from '../../lib/interactiveKit.js';
import { config } from '../../../config/index.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Removes a participant from the group.',
  replyHint: 'Please reply to a member\'s message, mention them using @, or provide their phone number.',
  error: 'Nice try, but I won\'t kick myself.',
  failed: 'Cannot kick the bot owner.',
  failed2: 'Cannot kick another group admin.',
  text: '🚫 *{value}* has been shown the door. 👋',
  footer: '{botName} • Ejected',
  label: '⚠️ Warn a Member',
  label2: 'Mute Group',
  label3: 'Group Info',
  message: '✅ *@{user}* is gone. Clean sweep. 👋',
};

export default {
  name: 'kick',
  aliases: ['remove', 'k'],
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

    if (target === sock.user.id.split(':')[0] + '@s.whatsapp.net') {
      return await m.reply.error(TEXT.error);
    }

    // Prevent kicking the bot owner or other group admins
    if (config.owner.includes(targetNumber)) {
      return await m.reply.error(TEXT.failed);
    }
    try {
      const meta = await sock.groupMetadata(m.from);
      const targetParticipant = meta.participants.find(p => p.id.includes(targetNumber));
      if (targetParticipant?.admin && !m.isOwner) {
        return await m.reply.error(TEXT.failed2);
      }
    } catch (_) {}

    await withReactionStatus(m, async () => {
      await sock.groupParticipantsUpdate(m.from, [target], 'remove');

      try {
        return await actionCard(sock, m.from, {
          text:   fill(TEXT.text, { value: targetNumber ? '@' + targetNumber : targetId.label }),
          footer: fill(TEXT.footer, { botName: brand.name }),
        }, [
          { label: TEXT.label,        cmd: `${p}warn` },
          { label: TEXT.label2,              cmd: `${p}mute` },
          { label: TEXT.label3,              cmd: `${p}groupinfo` },
        ], { quoted: m, mentions: [target] });
      } catch (_) {
        // Tier 2: plain reply
        await m.reply(fill(TEXT.message, { user: targetNumber }), {
          mentions: [target]
        });
      }
    });
  }
};
