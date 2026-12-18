import { db } from '../../database/db.js';
import { getSubscribers, fetchFact } from '../../lib/digestService.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Daily fact digest: subscribe, check status, or unsubscribe.',
  digestTime: '08:00',
  notSubscribed: 'This chat is not subscribed to the digest.',
  off: 'Digest off. This chat will no longer get the daily fact.',
  nextDigest: 'next digest: {time}',
  notSubscribedShort: 'not subscribed',
  status: '*Daily Digest*\nState: {state}\n{next}',
  stateOn: '✅ subscribed',
  stateOff: '❌ off',
  already: 'Already subscribed. Digest lands daily at {time}. *{prefix}unsubscribe* to stop.',
  subscribed: '✅ Subscribed — daily fact at {time}.\n\nHere is a taste:\n🧠 {sample}\n\n*{prefix}unsubscribe* to stop.',
};

export default {
  name: 'subscribe',
  aliases: ['unsubscribe', 'unsub', 'digest'],
  category: 'general',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, args, body, prefix }) => {
    const raw = (body || '').trim().toLowerCase();
    const isUnsub = raw.startsWith(`${prefix}unsubscribe`) || raw.startsWith(`${prefix}unsub`)
      || (raw.startsWith(`${prefix}digest`) && raw.endsWith('off'));
    const sub = (args[0] || '').toLowerCase();
    const wantsOff = isUnsub || sub === 'off' || sub === 'remove';
    const wantsStatus = sub === 'status' || sub === 'info';

    const subscribers = getSubscribers();

    if (wantsOff) {
      if (!subscribers[m.from]) {
        return await m.reply.info(TEXT.notSubscribed);
      }
      delete subscribers[m.from];
      try { db.save(); } catch (_) {}
      return await m.reply.success(TEXT.off);
    }

    if (wantsStatus) {
      const on = !!subscribers[m.from];
      const next = on ? fill(TEXT.nextDigest, { time: TEXT.digestTime }) : TEXT.notSubscribedShort;
      return await m.reply.info(fill(TEXT.status, { state: on ? TEXT.stateOn : TEXT.stateOff, next }));
    }

    if (subscribers[m.from]) {
      return await m.reply.info(fill(TEXT.already, { time: TEXT.digestTime, prefix }));
    }

    const sample = await fetchFact();
    subscribers[m.from] = { lastSentDate: null, createdAt: Date.now() };
    try { db.save(); } catch (_) {}
    return await m.reply.success(fill(TEXT.subscribed, { time: TEXT.digestTime, sample, prefix }));
  },
};
