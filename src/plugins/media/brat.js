/**
 * brat.js — .brat — turn text into a "brat" style sticker.
 *
 * Ported from LUNA MD plugins/sticker-brat.js, then from a brat-canvas
 * version that rendered locally. The art is now drawn in-process by
 * src/lib/bratCanvas.js: no generator service, no fetch, no timeout to
 * inherit. The old version fetched from a Hugging Face Space and the command
 * simply stopped working whenever that Space was asleep.
 *
 * The image is converted with the house `wa-sticker-formatter` package, the
 * same one the other sticker commands use, then sent as a reply to the
 * triggering message.
 *
 * Text is capped at 200 characters, the same ceiling the pasted version used:
 * past that the auto-fit font drops below legible size on a phone.
 */
import { Sticker, StickerTypes } from 'wa-sticker-formatter';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { renderBrat, MAX_TEXT } from '../../lib/bratCanvas.js';

export default {
  name: 'brat',
  aliases: [],
  category: 'media',
  description: `Turn text into a brat-style sticker. Usage: .brat <text> (max ${MAX_TEXT} characters)`,
  cooldown: 4000,
  execute: async ({ m, sock, args, prefix }) => {
    const text = (args || []).join(' ').trim();
    const p = prefix || '.';

    if (!text) {
      return m.reply(`Enter text\n\nExample:\n${p}brat hello world`);
    }

    if (text.length > MAX_TEXT) {
      return m.reply(`Text is too long — ${MAX_TEXT} characters max, you sent ${text.length}.`);
    }

    await withReactionStatus(m, async () => {
      try {
        const { buffer } = renderBrat(text);

        const sticker = new Sticker(buffer, {
          pack: 'NEXORA MD',
          author: 'NEXORA MD',
          type: StickerTypes.FULL,
          quality: 70,
        });

        const stickerBuffer = await sticker.toBuffer();
        await sock.sendMessage(m.from, { sticker: stickerBuffer }, { quoted: m });
      } catch (e) {
        console.error('[brat]', e);
        await m.reply('Could not render that sticker. Try shorter text.');
      }
    });
  },
};
