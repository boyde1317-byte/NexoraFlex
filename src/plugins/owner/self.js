import { actionCardWithAd } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';

// Edit text here
const TEXT = {
  description: "Restricts the bot to owner-only use (private mode).",
  selfModeEnabledOnly: `🔒 *Self mode enabled.*

Only the owner can use commands until you switch back.`,
  settingSaved: "Setting saved",
  switchPublic: "🌐 Switch to Public",
  antiCall: "📵 Anti-Call",
  selfMode: "🔒 SELF MODE",
};

/**
 * Switches the bot into private/self mode: only the owner (and other
 * numbers in config.owner) may run commands. Persisted to the database so
 * the mode survives restarts, and takes priority over config.publicMode's
 * static default (see src/handlers/message.js's private-mode guard).
 */
export default {
  name: 'self',
  aliases: ['private'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, sock, db, prefix }) => {
    const p = prefix || '.';
    db.setSessionSettings(sock, { publicMode: false });

    // Single message: branded externalAdReply thumbnail + quick-reply buttons
    // together, same visual as tagall.js's thumbnail but with actions attached.
    const thumbnailUrl = await getBrandThumbnail();
    return await actionCardWithAd(sock, m.from, {
      text:   TEXT.selfModeEnabledOnly,
      footer: TEXT.settingSaved,
    }, [
      { label: TEXT.switchPublic, cmd: `${p}public` },
      { label: TEXT.antiCall,        cmd: `${p}anticall` },
    ], {
      title: TEXT.selfMode,
      body:  'Setting saved',
      thumbnailUrl,
        originalImageUrl: thumbnailUrl,
        renderLargerThumbnail: true,
    }, { quoted: m });
  }
};
