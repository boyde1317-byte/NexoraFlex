import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Sets or removes the group profile picture.',
  message: '🗑️ Group profile picture removed.',
  failed: 'Failed to remove picture: {error}',
  replyHint: 'Reply to an image message or provide a URL.',
  failed2: 'Failed to download replied image: {error}',
  error: 'HTTP {status}',
  failed3: 'Failed to download image from URL: {error}',
  usage: 'Usage:\n• `{prefix}setgcpp <URL>` — Set from URL\n• `{prefix}setgcpp reply` — Set from replied image\n• `{prefix}setgcpp remove` — Remove picture',
  message2: '🖼️ Group profile picture updated. Fresh look! ✦',
  failed4: 'Failed to update group picture: {error}',
};

export default {
  name: 'setgcpp',
  aliases: ['gcpp', 'grouppp', 'setgroupicon', 'setgpic', 'gpic'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true, botAdmin: true },
  cooldown: 5000,

  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const input = args[0]?.toLowerCase() || '';

    // Remove picture
    if (input === 'remove' || input === 'delete' || input === 'reset') {
      try {
        await sock.groupRemovePicture(m.from);
        return await m.reply.success(TEXT.message);
      } catch (err) {
        return await m.reply.error(fill(TEXT.failed, { error: err.message }));
      }
    }

    let pictureBuffer = null;

    // From replied image
    if (input === 'reply' || (!input && m.quoted?.imageMessage)) {
      const quoted = m.quoted;
      if (!quoted) {
        return await m.reply.error(TEXT.replyHint);
      }
      try {
        pictureBuffer = await quoted.download();
      } catch (err) {
        return await m.reply.error(fill(TEXT.failed2, { error: err.message }));
      }
    } else if (input.startsWith('http://') || input.startsWith('https://')) {
      // From URL
      try {
        const res = await fetch(input);
        if (!res.ok) throw new Error(fill(TEXT.error, { status: res.status }));
        pictureBuffer = Buffer.from(await res.arrayBuffer());
      } catch (err) {
        return await m.reply.error(fill(TEXT.failed3, { error: err.message }));
      }
    } else {
      return await m.reply.error(
        fill(TEXT.usage, { prefix: p })
      );
    }

    await withReactionStatus(m, async () => {
      try {
        await sock.groupUpdatePicture(m.from, pictureBuffer);
        await m.reply.success(TEXT.message2);
      } catch (err) {
        await m.reply.error(fill(TEXT.failed4, { error: err.message }));
      }
    });
  }
};
