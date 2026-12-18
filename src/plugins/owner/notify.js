// Mass reactions can trigger WhatsApp spam/ban limits.
import { delay } from 'baileys';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Send N empty reactions to a chat. Usage: .notify <amount> [here|<target jid>] [delay ms] (owner only).",
  usageExampleCmdAmount: "Usage example: *{cmd} <amount> <?target> <?delay>*",
};

export default {
  name: 'notify',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix, commandName }) => {
    const p = prefix || '.';
    const cmd = commandName || 'notify';
    const text = args.join(' ').trim();
    if (!text || !parseInt(args[0], 10)) {
      return await m.reply(fill(TEXT.usageExampleCmdAmount, { cmd: p + cmd }));
    }

    const [jump, target, dely] = args;
    const much = parseInt(jump, 10);
    const sendto = (target === 'here' ? m.from : target) || m.from;
    const sabar = parseInt(dely, 10) || 500;

    const notif = {
      sessionTransparencyMetadata: {
        disclaimerText: '~ let me know',
        hcaId: `hca_${Date.now()}`,
        sessionTransparencyType: 1,
      },
    };

    const mContextInfo = {
      messageContextInfo: {
        botMetadata: {
          ...notif,
        },
      },
    };

    const reaction = {
      ...mContextInfo,
      reactionMessage: {
        key: {
          remoteJid: sendto,
          id: m.key?.id || m.id,
          fromMe: false,
        },
        text: '',
      },
    };

    await m.react('⏳');

    for (let i = 0; i < much; i++) {
      await sock.relayMessage(
        sendto,
        reaction,
        {
          additionalAttributes: {
            type: 'reaction',
          },
        }
      );

      await delay(sabar);
    }

    await m.react('');
  },
};
