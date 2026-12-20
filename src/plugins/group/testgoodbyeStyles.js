import { welcome1 } from '../../greetings/greetingStyles/welcome1.js';
import { welcome2 } from '../../greetings/greetingStyles/welcome2.js';
import { welcome3 } from '../../greetings/greetingStyles/welcome3.js';
import { welcome4 } from '../../greetings/greetingStyles/welcome4.js';
import { welcome5 } from '../../greetings/greetingStyles/welcome5.js';
import { resolveDisplayIdentity } from '../../lib/identity.js';

const STYLES = { 1: welcome1, 2: welcome2, 3: welcome3, 4: welcome4, 5: welcome5 };

// Edit text here
const TEXT = {
  description: 'Preview a goodbye style. Usage: .testgoodbye1 (styles 1-5)',
  failed: '⨯ Style {style} failed: {error}',
};

export default {
  name: 'testgoodbye1',
  aliases: ['testgoodbye2', 'testgoodbye3', 'testgoodbye4', 'testgoodbye5'],
  category: 'group',
  description: TEXT.description,
  cooldown: 3000,
  permissions: { groupOnly: true },
  execute: async ({ m, sock, commandName }) => {
    const styleId = parseInt(String(commandName || 'testgoodbye1').replace('testgoodbye', ''), 10) || 1;
    const userJid = m.mentionedJid?.[0] || m.sender;
    try {
      const identity = await resolveDisplayIdentity(sock, userJid, m.from).catch(() => null);
      const userMention = identity?.username ? `@${identity.username}`
        : identity?.number ? `@${identity.number}`
        : identity?.pushName ? `@${identity.pushName}` : '@member';
      let profilePicUrl = null;
      try { profilePicUrl = await sock.profilePictureUrl(userJid, 'image'); } catch {}
      const meta = await sock.groupMetadata(m.from).catch(() => null);
      const variables = {
        userNumber: userMention.slice(1),
        userMention,
        groupName: meta?.subject || 'this group',
        memberCount: meta?.participants?.length || 1,
        profilePicUrl,
        mentionJid: userJid,
      };
      const payload = await STYLES[styleId].render({ sock, jid: m.from, userJid, variables, isWelcome: false });
      await sock.sendMessage(m.from, { ...payload, mentions: [userJid] }, { quoted: m });
    } catch (e) {
      await m.reply(TEXT.failed.replace('{style}', styleId).replace('{error}', e.message));
    }
  },
};
