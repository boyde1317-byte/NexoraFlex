import { sendSocketResult } from '../../lib/socketCards.js';
import { hasSocketMethod } from '../../lib/socketTargets.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Request a registration code. Usage: .regcode <cc> <number> <mcc> [mnc] [sms|voice]",
  socketDoesNotExpose: "This socket does not expose requestRegistrationCode — the bot needs baileys 0.3.18-r22 or newer.",
  usageRegcodeCcNumber: "Usage: `.regcode <cc> <number> <mcc> [mnc] [sms|voice]`\n\nExample (Ghana): `.regcode 233 241234567 620 01 sms`\n\nThis sends a real verification code to that number. Only use it for a number you control.",
  registrationCode: "📩 REGISTRATION CODE",
  nextStep: "Next step",
  completeRegisterCodeConfirm: "Complete with .register <code> confirm",
  optionsStoredAuthCredentials: "Options stored in auth credentials",
  registrationCodeRequestFailed: "Registration code request failed: {detail}",
  rowStatus: "Status",
  rowNumber: "Number",
  rowMethod: "Method",
};

const METHODS = ['sms', 'voice', 'flash', 'wa_old'];

export default {
  name: 'regcode',
  aliases: ['requestregcode', 'regrequest'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 60000,
  permissions: { owner: true },
  execute: async ({ sock, m, args, jid }) => {
    if (!hasSocketMethod(sock, 'requestRegistrationCode')) {
      return await m.reply.error(TEXT.socketDoesNotExpose);
    }
    const cc = String(args[0] || '').replace(/[^0-9]/g, '');
    const national = String(args[1] || '').replace(/[^0-9]/g, '');
    const mcc = String(args[2] || '').replace(/[^0-9]/g, '');
    if (!cc || !national || !/^\d{3}$/.test(mcc)) {
      return await m.reply.error(TEXT.usageRegcodeCcNumber);
    }
    let mnc;
    let method = 'sms';
    for (const arg of args.slice(3)) {
      const v = String(arg).toLowerCase();
      if (METHODS.includes(v)) method = v;
      else if (/^\d+$/.test(v)) mnc = v;
    }
    try {
      const result = await sock.requestRegistrationCode({
        phoneNumberCountryCode: cc,
        phoneNumberNationalNumber: national,
        phoneNumberMobileCountryCode: mcc,
        ...(mnc ? { phoneNumberMobileNetworkCode: mnc } : {}),
        method,
      });
      return await sendSocketResult(sock, jid, m, {
        title: TEXT.registrationCode,
        rows: [
          [TEXT.rowNumber, `+${cc}${national}`],
          [TEXT.rowMethod, method],
          [TEXT.rowStatus, result?.status || 'unknown'],
          [TEXT.nextStep, TEXT.completeRegisterCodeConfirm],
        ],
        tips: [TEXT.optionsStoredAuthCredentials],
      });
    } catch (err) {
      console.error('[regcode]', err?.message || err);
      const detail = err?.reason || err?.message || err;
      return await m.reply.error(fill(TEXT.registrationCodeRequestFailed, { detail: detail }));
    }
  },
};
