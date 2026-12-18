import { strings } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Add the AI bot to this group (group only).',
  done: 'AI has been added 🫤',
  failed: 'Could not add the AI bot. Please try again.',
};

const AI_BOT_JID = String(
  process.env.AI_BOT_JID || '867051314767696@bot',
).trim();

function isValidBotJid(value) {
  return /^\d+@[a-z0-9._-]+$/i.test(value);
}

export default {
  name: 'addai',
  aliases: [],
  category: 'general',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock }) => {
    try {
      const groupJid = m.from;

      if (!groupJid.endsWith('@g.us')) {
        return await m.reply(strings.permissions.groupOnly);
      }

      if (!isValidBotJid(AI_BOT_JID)) {
        return await m.reply(strings.common.notConfigured);
      }

      await sock.groupParticipantsUpdate(groupJid, [AI_BOT_JID], 'add');

      await m.reply(TEXT.done);
    } catch (e) {
      console.error('[addai]', e);
      await m.reply(TEXT.failed);
    }
  },
};
