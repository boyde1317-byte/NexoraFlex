/**
 * igrandom.js — .igrandom — caption an Instagram-post style meme.
 *
 * Ported from Claudev's CANVASKU plugin of the same name. The twelve
 * templates, the two-box brightness/variance probe that finds the empty side
 * of a photo, and the stretched narrow type are his; the renderer lives in
 * src/lib/igMeme.js so the command stays thin.
 *
 * Differences from the original:
 *   - House contract (ESM, execute context) instead of a CommonJS handler
 *     with `handler.command` metadata.
 *   - Every string is English, and the usage block is built from the live
 *     prefix and command name so an alias prints its own spelling.
 *   - Text is capped at MAX_TEXT. The font loop bottoms out at 20px, so past
 *     a point the caption simply runs off the photo; refusing beats shipping
 *     a broken-looking meme.
 *   - Reactions and typing presence come from withReactionStatus, so the
 *     trigger gets the same hourglass/tick/cross as the rest of the bot.
 */
import { renderIgMeme, MAX_TEXT } from '../../lib/igMeme.js';
import { withReactionStatus } from '../../lib/cosmetics.js';

export default {
  name: 'igrandom',
  aliases: ['igmeme', 'igpost'],
  category: 'media',
  description: 'Turn a line of text into an Instagram-post meme. Usage: .igrandom <text>',
  cooldown: 6000,
  execute: async ({ m, sock, args, prefix, commandName }) => {
    const p = prefix || '.';
    const cmd = commandName || 'igrandom';

    const typed = (args || []).join(' ').trim();
    const quoted = String(m.quoted?.text || m.quoted?.body || '').trim();
    const content = (typed || quoted).trim();

    if (!content) {
      return m.reply(
        `📸 *IG RANDOM MEME*\n\n` +
          `*How to use*\n` +
          `• ${p}${cmd} <text>\n` +
          `• or reply to a message with ${p}${cmd}\n\n` +
          `*Example*\n` +
          `${p}${cmd} that feeling when the deploy finally works`
      );
    }

    if (content.length > MAX_TEXT) {
      return m.reply.error(
        `That is ${content.length} characters. Keep it under ${MAX_TEXT} so the caption still fits the photo.`
      );
    }

    try {
      const { buffer } = await withReactionStatus(m, async () => renderIgMeme(content));

      await sock.sendMessage(
        m.from,
        {
          image: buffer,
          mimetype: 'image/jpeg',
          caption: `✨ *IG Random:* "${content}"\n_Templates and renderer: Claudev_`,
        },
        { quoted: m }
      );
    } catch (err) {
      return m.reply.error(`Could not build the meme: ${err?.message || err}`);
    }
  },
};
