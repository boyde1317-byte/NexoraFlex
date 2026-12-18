import { getChannelContext } from '../../lib/channelPromo.js';
import { baileysBridge } from '../../core/baileysBridge.js';

// Edit text here
const TEXT = {
  description: "Send a round PTV video to the NEXORA channel. Usage: reply to a video with .ptvchan",
};

export default {
  name: 'ptvchan',
  aliases: ['ptvch', 'ptvchanel'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 5000,
  execute: async ({ m, sock, prefix, args = [] }) => {
    const q = m.quoted || m;
    const mime = q.msg?.mimetype || q.mimetype || q.mediaType || '';
    if (!/video/.test(mime)) {
      return await m.reply(
        `⚠️ *How to Use PTV Channel*\n\nReply to a video with the command:\n*${prefix || '.'}ptvchan*\n\nExample: reply to a video with \`${prefix || '.'}ptvchan\``
      );
    }

    const channel = getChannelContext();
    if (!channel?.jid) {
      return await m.reply.error('No channel set. Run `.setchannel <...@newsletter>` first, then try again.');
    }

    await m.reply('⏳ _Sending round PTV to the Channel..._');
    try {
      const videoBuffer = await q.download();
      if (!videoBuffer) throw new Error('Download failed');

      // `-u <username>` tags the bubble with a participant_username attribute
      const uIdx = args.findIndex(a => a === '-u' || a === '--u' || a === '--username');
      const username = uIdx !== -1 ? args[uIdx + 1] : undefined;

      await baileysBridge.sendPtvMessage(sock, channel.jid, {
        video: videoBuffer,
        mimetype: 'video/mp4',
        username,
      });

      await m.react('✅');
      return await m.reply(`✅ *Success!*\nRound PTV sent to the Channel\n${channel.name || channel.jid}\nID: ${channel.jid}\n\n© 2026 NEXORA MD`);
    } catch (e) {
      console.error('[ptvchan]', e);
      try { await m.react('❌'); } catch (_) {}
      return await m.reply(`❌ *Failed!*\n\nMake sure the bot is an ADMIN of the Channel.\nError: ${e.message}`);
    }
  },
};
