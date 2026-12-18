import { sendSocketResult, sendUsernameTakenCard } from '../../lib/socketCards.js';
import { normalizeUsername, hasSocketMethod } from '../../lib/socketTargets.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Check if a WhatsApp username is available. Usage: .checkusername <name>",
  socketDoesNotExpose: "This socket does not expose checkUsername — the bot needs baileys 0.3.18-r22 or newer.",
  usageCheckusernameNameOne: "Usage: `.checkusername <name>` — one username, no spaces. Example: `.checkusername nexora`",
  usernameCheck: "🔎 USERNAME CHECK",
  available: "✅ Available",
  setUsername: "✏️ Set this username",
  usernameCheckFailedErr: "Username check failed: {err}",
  rowStatus: "Status",
};

export default {
  name: 'checkusername',
  aliases: ['usernamecheck'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, jid, prefix }) => {
    if (!hasSocketMethod(sock, 'checkUsername')) {
      return await m.reply.error(TEXT.socketDoesNotExpose);
    }
    const username = normalizeUsername(args[0]);
    if (!username || /\s/.test(username)) {
      return await m.reply.error(TEXT.usageCheckusernameNameOne);
    }
    try {
      const result = await sock.checkUsername(username);
      if (result?.available) {
        const setCmd = `${prefix || '.'}setusername ${result.username}`;
        return await sendSocketResult(sock, jid, m, {
          title: TEXT.usernameCheck,
          rows: [
            ['Username', `@${result.username}`],
            [TEXT.rowStatus, TEXT.available],
          ],
          suggest: [setCmd],
          buttons: [{ kind: 'action', label: TEXT.setUsername, cmd: setCmd }],
        });
      }
      return await sendUsernameTakenCard(sock, jid, m, prefix, username, result, 'checkusername');
    } catch (err) {
      console.error('[checkusername]', err?.message || err);
      return await m.reply.error(fill(TEXT.usernameCheckFailedErr, { err: err?.message || err }));
    }
  },
};
