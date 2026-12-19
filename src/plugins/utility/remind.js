import { addReminder, listReminders, remove, clearReminders, formatDuration } from '../../lib/services.js';
import crypto from 'node:crypto';
import { richTableCard } from '../../lib/interactiveKit.js';
import { nativeButtons as btn } from '../../lib/nativeButtons.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Persistent reminders: .remind <30m|2h|1d> <text> • .remind list/cancel/clear',
  empty: 'No active reminders. Set one with `{prefix}remind 30m <text>`.',
  message: '⏰ REMINDERS',
  title: '⏰ YOUR REMINDERS ({length})',
  message2: 'Reminder',
  message3: 'Fires in',
  message4: 'ID',
  footer: 'Cancel with {prefix}remind cancel <ID>',
  usage: 'Usage: `{prefix}remind cancel <ID>` — find IDs via `{prefix}remind list`.',
  empty2: 'No reminder `{id}` under your name.',
  message5: 'Reminder `{id}` cancelled.',
  message6: '{n} reminder{value} cleared.',
  empty3: 'You had no active reminders.',
  message7: '*Usage*\n• `{prefix}remind 30m Check the oven`\n• `{prefix}remind 2h30m Call mom`\n• `{prefix}remind 1d Submit the report`\n\n*Manage*\n• `{prefix}remind list` — pending reminders\n• `{prefix}remind cancel <ID>`\n• `{prefix}remind clear`\n\n_Reminders survive bot restarts; anything that comes due while I am offline is delivered up to 24h late._',
  message8: '⏰ REMIND',
  message9: 'Start with a duration like `30m`, `2h`, `1d` — then the text. Example: `{prefix}remind 15m Stretch`.',
  message10: 'Add a message: `{prefix}remind 15m Stretch`.',
  label: '🔔 Also on my phone',
  cancelLabel: '❌ Cancel phone reminder',
  listLabel: '📋 My reminders',
  message11: '❯ *Message:* {text}\n❯ *Fires in:* {value}\n❯ *ID:* `{id}`\n\n_I\'ll ping you here when it\'s time — even if I restart in between._',
  message12: '⏰ REMINDER SET',
  footer2: '{botName} Reminders',
};

/**
 * Native device-reminder CTAs (cta_reminder / cta_cancel_reminder).
 * On by default; NEXORA_REMINDER_CTA=0 turns them off for a device that
 * does not render them.
 */
const deviceReminderEnabled = () => {
  const v = String(process.env.NEXORA_REMINDER_CTA ?? '').trim().toLowerCase();
  return !['0', 'false', 'off', 'no'].includes(v);
};

// Compound duration: "2h30m", "1d", "45s", "10m"
const DUR_RE = /^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i;
const UNIT_MS = { d: 86400000, h: 3600000, m: 60000, s: 1000 };

function parseDuration(str) {
  const m = str.match(/^((?:\d+[dhms])+)$/i);
  if (!m) return 0;
  let ms = 0;
  for (const part of str.toLowerCase().match(/\d+[dhms]/g) || []) {
    ms += parseInt(part) * UNIT_MS[part.slice(-1)];
  }
  return ms;
}

export default {
  name: 'remind',
  aliases: ['remindme'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ sock, m, args , prefix }) => {
    const p = prefix || '.';
    const sub = args[0]?.toLowerCase();

    if (sub === 'list') {
      const list = listReminders(m.from);
      if (!list.length) return await m.reply.info(fill(TEXT.empty, { prefix: p }), TEXT.message);
      await m.react('⏰');
      return await richTableCard(sock, m.from, {
        title: fill(TEXT.title, { length: list.length }),
        headers: ['#', TEXT.message2, TEXT.message3, TEXT.message4],
        rows: list.map((r, i) => [String(i + 1), r.text.length > 40 ? r.text.slice(0, 37) + '…' : r.text, formatDuration(r.triggerAt - Date.now()), r.id]),
        footer: fill(TEXT.footer, { prefix: p }),
      }, { quoted: m });
    }

    if (sub === 'cancel') {
      const id = args[1];
      if (!id) return await m.reply.warn(fill(TEXT.usage, { prefix: p }));
      if (!remove(id, m.from)) return await m.reply.warn(fill(TEXT.empty2, { id }));
      return await m.reply.success(fill(TEXT.message5, { id }));
    }
    if (sub === 'clear') {
      const n = clearReminders(m.from);
      return n
        ? await m.reply.success(fill(TEXT.message6, { n, value: n > 1 ? 's' : '' }))
        : await m.reply.info(TEXT.empty3);
    }

    if (!args.length) {
      return await m.reply.info(
        fill(TEXT.message7, { prefix: p }),
        TEXT.message8,
      );
    }

    const durStr = args[0];
    const ms = parseDuration(durStr);
    if (!ms) return await m.reply.warn(fill(TEXT.message9, { prefix: p }));
    const text = args.slice(1).join(' ').trim();
    if (!text) return await m.reply.warn(fill(TEXT.message10, { prefix: p }));

    const res = addReminder({ jid: m.from, text, triggerAt: Date.now() + ms });
    if (res.error) return await m.reply.warn(res.error);
    const { reminder } = res;
    await m.react('⏰');

    const cardText =
      fill(TEXT.message11, { text, value: formatDuration(ms), id: reminder.id });

    if (!deviceReminderEnabled()) {
      return await m.reply.info(cardText, TEXT.message12);
    }

    // Hand-built like .test2/.reminder: routing cta_reminder through
    // mixedCard sent bare text with no button on device.
    return await sock.relayMessage(
      m.from,
      {
        messageContextInfo: { messageSecret: crypto.randomBytes(32) },
        interactiveMessage: {
          header: { title: TEXT.message12, subtitle: TEXT.label },
          body: { text: cardText },
          footer: { text: fill(TEXT.footer2, { botName: brand.name }) },
          nativeFlowMessage: {
            buttons: [
              btn.ctaReminder(TEXT.label, reminder.id),
              btn.ctaCancelReminder(TEXT.cancelLabel, reminder.id),
              btn.quickReply(TEXT.listLabel, `${p}remind list`),
            ],
            messageVersion: 1,
          },
          contextInfo: { expiration: 7776000, disappearingMode: { initiator: 0 } },
        },
      },
      {
        additionalAttributes: { expiration: '7776000' },
        additionalNodes: [{
          tag: 'biz',
          attrs: {},
          content: [{
            tag: 'interactive',
            attrs: { type: 'native_flow', v: '1' },
            content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
          }],
        }],
      },
    );
  },
};
