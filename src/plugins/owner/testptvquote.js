import { buildFakePtvQuote } from '../../lib/waUtils.js';

// Edit text here
const TEXT = {
  description: "Test the decorative fake PTV quote. Usage: .testptvquote [seconds]",
};

export default {
  name: 'testptvquote',
  aliases: ['ptvquote'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, sock, args }) => {
    const seconds = Math.max(1, Math.min(60, Number(args[0]) || 8));
    return sock.sendMessage(
      m.from,
      { text: `🧪 Fake PTV quote test\n\nDuration: ${seconds}s\nNo video was attached.` },
      { quoted: buildFakePtvQuote({ seconds }) },
    );
  },
};
