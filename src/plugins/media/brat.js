import { Sticker, StickerTypes } from 'wa-sticker-formatter';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { renderBrat, MAX_TEXT } from '../../lib/bratCanvas.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Turn text into a brat-style sticker (max {max} characters).',
  usage: 'Enter text\n\nExample:\n{prefix}brat hello world',
  textIsTooLong: 'Text is too long — {max} characters max, you sent {count}.',
  md: 'NEXORA MD',
  couldNotRenderThat: 'Could not render that sticker. Try shorter text.',
};

export default {
  name: 'brat',
  aliases: [],
  category: 'media',
  description: fill(TEXT.description, { max: MAX_TEXT }),
  cooldown: 4000,
  execute: async ({ m, sock, args, prefix }) => {
    const text = (args || []).join(' ').trim();
    const p = prefix || '.';

    if (!text) {
      return m.reply(fill(TEXT.usage, { prefix: p }));
    }

    if (text.length > MAX_TEXT) {
      return m.reply(fill(TEXT.textIsTooLong, { max: MAX_TEXT, count: text.length }));
    }

    await withReactionStatus(m, async () => {
      try {
        const { buffer } = renderBrat(text);

        const sticker = new Sticker(buffer, {
          pack: TEXT.md,
          author: TEXT.md,
          type: StickerTypes.FULL,
          quality: 70,
        });

        const stickerBuffer = await sticker.toBuffer();
        await sock.sendMessage(m.from, { sticker: stickerBuffer }, { quoted: m });
      } catch (e) {
        console.error('[brat]', e);
        await m.reply(TEXT.couldNotRenderThat);
      }
    });
  },
};
