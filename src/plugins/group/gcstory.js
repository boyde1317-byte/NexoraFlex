import { withReactionStatus } from '../../lib/cosmetics.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Sends a Group Story (status) to the current group.',
  replyHint: '*Group Story Sender*\n\n• `{prefix}gcstory text <message>` — Text story\n• `{prefix}gcstory image <caption>` — Image story (reply to image)\n• `{prefix}gcstory video <caption>` — Video story (reply to video)\n• `{prefix}gcstory audio` — Audio story (reply to audio)',
  error: 'Provide text. Example: `{prefix}gcstory text Hello group!`',
  message: '✅ *Text Group Story Sent*',
  replyHint2: 'Reply to an image message.',
  message2: '✅ *Image Group Story Sent*\nCaption: {value}',
  replyHint3: 'Reply to a video message.',
  message3: '✅ *Video Group Story Sent*\nCaption: {value}',
  message4: '✅ *Audio Group Story Sent*',
  error2: 'Unknown type: `{subcommand}`. Use: text, image, video, or audio.',
  failed: 'Failed to send group story: {error}',
  none: 'None',
};

export default {
  name: 'gcstory',
  aliases: ['groupstory', 'swgc', 'gstatus'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true, botAdmin: true },
  cooldown: 8000,

  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const subcommand = (args[0] || '').toLowerCase();
    const restArgs = args.slice(1);
    const cleanText = restArgs.join(' ').trim();

    if (!subcommand) {
      return await m.reply.error(
        fill(TEXT.replyHint, { prefix: p })
      );
    }

    await withReactionStatus(m, async () => {
      try {
        let content;

        if (subcommand === 'text') {
          if (!cleanText) {
            return await m.reply.error(fill(TEXT.error, { prefix: p }));
          }
          content = { text: cleanText };
          await sock.sendGroupStatus(m.from, content);
          await m.reply.success(TEXT.message);
        } else if (subcommand === 'image' || subcommand === 'photo') {
          const quoted = m.quoted;
          if (!quoted || (!quoted.imageMessage && !quoted.message?.imageMessage)) {
            return await m.reply.error(TEXT.replyHint2);
          }
          const buffer = await quoted.download();
          content = { image: buffer, caption: cleanText || undefined };
          await sock.sendGroupStatus(m.from, content);
          await m.reply.success(fill(TEXT.message2, { value: cleanText || TEXT.none }));
        } else if (subcommand === 'video') {
          const quoted = m.quoted;
          if (!quoted || (!quoted.videoMessage && !quoted.message?.videoMessage)) {
            return await m.reply.error(TEXT.replyHint3);
          }
          const buffer = await quoted.download();
          content = { video: buffer, caption: cleanText || undefined };
          await sock.sendGroupStatus(m.from, content);
          await m.reply.success(fill(TEXT.message3, { value: cleanText || TEXT.none }));
        } else if (subcommand === 'audio' || subcommand === 'voice') {
          const quoted = m.quoted;
          if (!quoted || (!quoted.audioMessage && !quoted.message?.audioMessage)) {
            return await m.reply.error(strings.common.replyToAudio);
          }
          const buffer = await quoted.download();
          content = { audio: buffer, ptt: true };
          await sock.sendGroupStatus(m.from, content);
          await m.reply.success(TEXT.message4);
        } else {
          return await m.reply.error(
            fill(TEXT.error2, { subcommand })
          );
        }
      } catch (err) {
        await m.reply.error(fill(TEXT.failed, { error: err.message }));
      }
    });
  }
};
