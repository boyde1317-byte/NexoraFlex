import { sendSocketResult } from '../../lib/socketCards.js';
import { normalizeUsername, hasSocketMethod } from '../../lib/socketTargets.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Find a user by WhatsApp username. Usage: .finduser <name> [pin]",
  socketDoesNotExpose: "This socket does not expose findUserByUsername — the bot needs baileys 0.3.18-r22 or newer.",
  usageFinduserNamePin: "Usage: `.finduser <name> [pin]` — example: `.finduser nexora`",
  noUserFoundUsername: "No user found for *@{username}*.",
  usernameLookup: "👤 USERNAME LOOKUP",
  contacts: "In contacts",
  copyJid: "📋 Copy JID",
  usernameLookupFailedErr: "Username lookup failed: {err}",
};

export default {
  name: 'finduser',
  aliases: ['findbyusername', 'whoisusername'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, jid }) => {
    if (!hasSocketMethod(sock, 'findUserByUsername')) {
      return await m.reply.error(TEXT.socketDoesNotExpose);
    }
    const username = normalizeUsername(args[0]);
    if (!username || /\s/.test(username)) {
      return await m.reply.error(TEXT.usageFinduserNamePin);
    }
    try {
      const found = await sock.findUserByUsername(username, args[1]);
      if (!found?.jid) {
        return await m.reply(fill(TEXT.noUserFoundUsername, { username: username }));
      }
      return await sendSocketResult(sock, jid, m, {
        title: TEXT.usernameLookup,
        rows: [
          ['Username', `@${username}`],
          ['JID', found.jid],
          [TEXT.contacts, found.contact ? 'Yes' : 'No'],
        ],
        code: found.jid,
        buttons: [{ kind: 'copy', label: TEXT.copyJid, value: found.jid }],
      });
    } catch (err) {
      console.error('[finduser]', err?.message || err);
      return await m.reply.error(fill(TEXT.usernameLookupFailedErr, { err: err?.message || err }));
    }
  },
};
