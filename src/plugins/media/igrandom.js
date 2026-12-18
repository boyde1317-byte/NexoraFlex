import { renderIgMeme, MAX_TEXT } from '../../lib/igMeme.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Turn a line of text into an Instagram-post meme.',
  igRandomMemeHow: '📸 *IG RANDOM MEME*\n\n*How to use*\n• {prefix}{command} <text>\n• or reply to a message with {prefix}{command}\n\n*Example*\n{prefix}{command} that feeling when the deploy finally works',
  thatIsCharactersKeep: 'That is {count} characters. Keep it under {max} so the caption still fits the photo.',
  igRandomTemplatesAnd: '✨ *IG Random:* "{content}"\n_Templates and renderer: Claudev_',
  couldNotBuildThe: 'Could not build the meme: {errorMessage}',
};

export default {
  name: 'igrandom',
  aliases: ['igmeme', 'igpost'],
  category: 'media',
  description: TEXT.description,
  cooldown: 6000,
  execute: async ({ m, sock, args, prefix, commandName }) => {
    const p = prefix || '.';
    const cmd = commandName || 'igrandom';

    const typed = (args || []).join(' ').trim();
    const quoted = String(m.quoted?.text || m.quoted?.body || '').trim();
    const content = (typed || quoted).trim();

    if (!content) {
      return m.reply(
        fill(TEXT.igRandomMemeHow, { prefix: p, command: cmd })
      );
    }

    if (content.length > MAX_TEXT) {
      return m.reply.error(
        fill(TEXT.thatIsCharactersKeep, { count: content.length, max: MAX_TEXT })
      );
    }

    try {
      const { buffer } = await withReactionStatus(m, async () => renderIgMeme(content));

      await sock.sendMessage(
        m.from,
        {
          image: buffer,
          mimetype: 'image/jpeg',
          caption: fill(TEXT.igRandomTemplatesAnd, { content: content }),
        },
        { quoted: m }
      );
    } catch (err) {
      return m.reply.error(fill(TEXT.couldNotBuildThe, { errorMessage: err?.message || err }));
    }
  },
};
