import { actionCardWithAd } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';

// Edit text here
const TEXT = {
  description: "Allows everyone to use the bot (public mode).",
  publicModeEnabledEveryone: `🌐 *Public mode enabled.*

Everyone can now use commands.`,
  settingSaved: "Setting saved",
  switchSelf: "🔒 Switch to Self",
  antiCall: "📵 Anti-Call",
  publicMode: "🌐 PUBLIC MODE",
};

/**
 * Switches the bot into public mode: anyone can run non-owner-restricted
 * commands. Persisted to the database so the mode survives restarts, and
 * takes priority over config.publicMode's static default (see
 * src/handlers/message.js's private-mode guard).
 */
export default {
  name: 'public',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, sock, db, prefix }) => {
    const p = prefix || '.';
    db.setSessionSettings(sock, { publicMode: true });

    // Single message: branded externalAdReply thumbnail + quick-reply buttons
    // together, same visual as tagall.js's thumbnail but with actions attached.
    const thumbnailUrl = await getBrandThumbnail();
    return await actionCardWithAd(sock, m.from, {
      text:   TEXT.publicModeEnabledEveryone,
      footer: TEXT.settingSaved,
    }, [
      { label: TEXT.switchSelf, cmd: `${p}self` },
      { label: TEXT.antiCall,      cmd: `${p}anticall` },
    ], {
      title: TEXT.publicMode,
      body:  'Setting saved',
      thumbnailUrl,
        originalImageUrl: thumbnailUrl,
        renderLargerThumbnail: true,
    }, { quoted: m });
  }
};
