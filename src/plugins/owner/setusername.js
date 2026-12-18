import { sendSocketResult, sendUsernameTakenCard } from '../../lib/socketCards.js';
import { normalizeUsername, hasSocketMethod } from '../../lib/socketTargets.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Set the bot's WhatsApp username. Usage: .setusername <name>",
  socketDoesNotExpose: "This socket does not expose the username methods — the bot needs baileys 0.3.18-r22 or newer.",
  usageSetusernameNameOne: "Usage: `.setusername <name>` — one username, no spaces. Example: `.setusername nexora`",
  usernameSet: "✅ USERNAME SET",
  botUsernameSetUsername: "Bot username set to *@{username}*.",
  settingUsernameFailedErr: "Setting the username failed: {err}",
};

export default {
  name: 'setusername',
  aliases: ['setuser'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 10000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, jid, prefix }) => {
    if (!hasSocketMethod(sock, 'checkUsername') || !hasSocketMethod(sock, 'setUsername')) {
      return await m.reply.error(TEXT.socketDoesNotExpose);
    }
    const username = normalizeUsername(args[0]);
    if (!username || /\s/.test(username)) {
      return await m.reply.error(TEXT.usageSetusernameNameOne);
    }
    try {
      const check = await sock.checkUsername(username);
      if (!check?.available) {
        return await sendUsernameTakenCard(sock, jid, m, prefix, username, check, 'setusername');
      }
      await sock.setUsername(username);
      return await sendSocketResult(sock, jid, m, {
        title: TEXT.usernameSet,
        text: fill(TEXT.botUsernameSetUsername, { username: username }),
      });
    } catch (err) {
      console.error('[setusername]', err?.message || err);
      return await m.reply.error(fill(TEXT.settingUsernameFailedErr, { err: err?.message || err }));
    }
  },
};
