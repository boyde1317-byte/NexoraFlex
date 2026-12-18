import { actionCard } from '../../lib/interactiveKit.js';
import { sendSocketResult } from '../../lib/socketCards.js';
import { hasSocketMethod } from '../../lib/socketTargets.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Complete registration with a code. Usage: .register <code> confirm",
  socketDoesNotExpose: "This socket does not expose register — the bot needs baileys 0.3.18-r22 or newer.",
  usageRegisterCodeConfirm: "Usage: `.register <code> confirm`\n\nRun `.regcode` first, for a number you control — this replaces the bot's session identity.",
  replacesBotSessionIdentity: "⚠️ This replaces the bot's session identity with the registered number.\n\nOnly proceed after `.regcode`, for a number you control.\n\nTap to confirm, or run `{confirmCmd}`",
  nexoraConfirmRequired: "NEXORA • Confirm required",
  yesRegister: "⚠️ Yes, register",
  registrationComplete: "✅ REGISTRATION COMPLETE",
  expectBotReconnectAs: "Expect the bot to reconnect as the new account",
  registrationFailedDetail: "Registration failed: {detail}",
  rowLogin: "Login",
  rowStatus: "Status",
};

export default {
  name: 'register',
  aliases: ['regcomplete'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 60000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, jid, prefix }) => {
    if (!hasSocketMethod(sock, 'register')) {
      return await m.reply.error(TEXT.socketDoesNotExpose);
    }
    const code = String(args[0] || '').replace(/[^0-9-]/g, '');
    const p = prefix || '.';
    if (!code) {
      return await m.reply.error(TEXT.usageRegisterCodeConfirm);
    }
    if (!args.map(a => String(a).toLowerCase()).includes('confirm')) {
      const confirmCmd = `${p}register ${code} confirm`;
      return await actionCard(sock, jid, {
        text: fill(TEXT.replacesBotSessionIdentity, { confirmCmd: confirmCmd }),
        footer: TEXT.nexoraConfirmRequired,
      }, [
        { label: TEXT.yesRegister, cmd: confirmCmd },
      ], { quoted: m });
    }
    try {
      const result = await sock.register(code);
      return await sendSocketResult(sock, jid, m, {
        title: TEXT.registrationComplete,
        rows: [
          [TEXT.rowLogin, result?.login || 'unknown'],
          [TEXT.rowStatus, result?.status || 'unknown'],
        ],
        tips: [TEXT.expectBotReconnectAs],
      });
    } catch (err) {
      console.error('[register]', err?.message || err);
      const detail = err?.reason || err?.message || err;
      return await m.reply.error(fill(TEXT.registrationFailedDetail, { detail: detail }));
    }
  },
};
