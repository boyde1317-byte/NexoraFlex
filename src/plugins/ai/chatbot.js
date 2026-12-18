/**
 * chatbot.js — AI-powered auto-reply toggle.
 *
 * Owner or group admin can enable/disable.
 */
import { db } from '../../database/db.js';
import { aiTextGenerator } from '../../assets/aiTextGenerator.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Manage AI auto-replies; group replies require a mention or reply to Nexora.",
  aiAutoReplyValue: "AI auto-reply is {value} for {value2}.",
  titleChatbotStatus: "Chatbot Status",
  aiAutoReplyValue2: "AI auto-reply {value} for {value2}.",
  titleChatbot: "Chatbot",
};

export default {
  name: 'chatbot',
  aliases: ['autoreply', 'aireply'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 3000,
  permissions: { owner: true, admin: true },
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';

    if (!aiTextGenerator.isEnabled()) {
      return await m.reply.error(
        strings.common.notConfigured
      );
    }

    const arg = args[0]?.toLowerCase();
    const isGroup = m.isGroup;

    if (!arg || !['on', 'off', 'status'].includes(arg)) {
      const current = isGroup
        ? db.getGroup(m.from)?.chatbot
        : db.getUser(m.sender)?.chatbot;
      return await m.reply(
        asciiBuilder.box(TEXT.titleChatbot, [
          `AI auto-reply is currently: ${current ? '✅ ON' : '❌ OFF'}`,
          `Scope: ${isGroup ? 'This group' : 'Your DM'}`,
          `Using ${p}ai starts an ongoing conversation context. In groups, messages must mention or reply to Nexora to get a response.`,
          ``,
          `Usage:`,
          `  \`${p}chatbot on\`  — Enable AI auto-reply`,
          `  \`${p}chatbot off\` — Disable AI auto-reply`,
          `  \`${p}chatbot status\` — Check current status`,
        ])
      );
    }

    if (arg === 'status') {
      const current = isGroup
        ? db.getGroup(m.from)?.chatbot
        : db.getUser(m.sender)?.chatbot;
      return await m.reply.info(
        fill(TEXT.aiAutoReplyValue, { value: (current ? '✅ enabled' : '❌ disabled'), value2: (isGroup ? 'this group' : 'your DM') }),
        TEXT.titleChatbotStatus
      );
    }

    const enabled = arg === 'on';

    if (isGroup) {
      db.setGroup(m.from, { chatbot: enabled });
    } else {
      db.setUser(m.sender, { chatbot: enabled });
    }

    return await m.reply.success(
      fill(TEXT.aiAutoReplyValue2, { value: (enabled ? '✅ enabled' : '❌ disabled'), value2: (isGroup ? 'this group' : 'your DM') })
    );
  },
};
