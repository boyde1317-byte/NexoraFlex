
import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { checkNumber, BAN_STATUS_TEXT, TOKENLESS_UA } from '../../lib/bancheck.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Check whether a number is on WhatsApp, banned, or never registered. Usage: .check <number> (or reply / @mention)',
  failed: 'That member is only reachable by an internal account ID — their number can\'t be checked directly.',
  usage: 'Usage: *{prefix}check <number>*\nExample: `{prefix}check +233 54 123 4567`\nOr reply to a message / @mention someone to check their number.',
  message: 'Checking with WhatsApp…',
  failed2: 'Check failed: {value}',
  message2: 'Last confirmed active: {value}',
  message3: 'Server reason: {result}',
  message4: '⚠️ WhatsApp is rate-limiting checks — result based on local data only.',
  message5: '⚠️ Probe UA outdated — bump TOKENLESS_UA in src/lib/bancheck.js (currently {value}).',
};

export default {
  name: 'check',
  aliases: ['wa'], // 'checkwa' reserved for the owner ban-status plugin
  category: 'utility',
  description: TEXT.description,
  cooldown: 15000,

  execute: async ({ m, sock, args , prefix }) => {
    const p = prefix || '.';
    // resolve target: explicit number > @mention > quoted sender > usage
    const digits = args.join('').replace(/\D/g, '');
    const mention = m.msg?.contextInfo?.mentionedJid?.[0] || m.mentionedJid?.[0];
    const quoted = m.quoted?.sender;
    let target = digits;
    if (!target && (mention || quoted)) {
      const srcJid = mention || quoted;
      const id = await resolveDisplayIdentity(sock, srcJid, m.isGroup ? m.from : null);
      if (id.number) target = id.number;
      else return m.reply.warn(TEXT.failed);
    }

    if (!target || target.replace(/\D/g, '').length < 7) {
      return m.reply.warn(
        fill(TEXT.usage, { prefix: p })
      );
    }

    await m.reply.loading(TEXT.message);
    let result;
    try {
      result = await checkNumber(sock, target);
    } catch (err) {
      return m.reply.error(fill(TEXT.failed2, { value: err?.message || err }));
    }

    const pretty = `+${result.number}`;
    const lines = [`📱 *${pretty}* — ${BAN_STATUS_TEXT[result.ban]}`];

    switch (result.ban) {
      case 'likely_banned': {
        const at = result.evidence?.wasActive?.at;
        if (at) lines.push(fill(TEXT.message2, { value: new Date(at).toUTCString() }));
        break;
      }
      case 'banned':
        if (result.evidence?.probe?.reason) lines.push(fill(TEXT.message3, { result: result.evidence.probe.reason }));
        break;
      default:
        break;
    }
    if (result.evidence?.probe?.verdict === 'throttled') {
      lines.push(TEXT.message4);
    }
    if (result.evidence?.probe?.verdict === 'old_version') {
      lines.push(fill(TEXT.message5, { value: TOKENLESS_UA.split(' ')[0] }));
    }

    return result.ban === 'banned' || result.ban === 'likely_banned'
      ? m.reply.warn(lines.join('\n'))
      : m.reply.success(lines.join('\n'));
  },
};
