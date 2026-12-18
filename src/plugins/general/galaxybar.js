import { generateWAMessageFromContent } from 'baileys';
import {
  BAR_PROBES,
  getBarProbe,
  resolveBarProbe,
  barSlots,
  barIsEmpty,
  buildBarCarrier,
} from '../../lib/galaxyBar.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Sends the galaxy bar as an empty container, one slot at a time.',
  listTitle: '🫙 *Galaxy bar probes*\n',
  listRow: '• `{id}` — {label}\n   {note}',
  listUsage: '\n_Usage: {prefix}galaxybar <id> [text]_',
  unknownProbe: 'Unknown probe: *{id}*\n\nIds: {ids}',
  refused: 'The client refused that bar: {error}',
  sent: 'Sent: {label}',
  slots: 'Slots: {slots}',
  noSlots: 'none (bar is {})',
  bytes: 'Bytes: {bytes}',
  buttonsSuffix: ' + {count} button',
};

export default {
  name: 'galaxybar',
  aliases: ['gbar'],
  category: 'general',
  description: TEXT.description,
  usage: '[id] [text] | list',
  cooldown: 3000,
  execute: async ({ sock, m, args, prefix }) => {
    const jid = m.from;
    const p = prefix || '.';
    const first = String(args[0] || '').trim();
    const rest = args.slice(1).join(' ').trim();

    if (first.toLowerCase() === 'list') {
      const lines = [TEXT.listTitle];
      for (const probe of BAR_PROBES) {
        lines.push(fill(TEXT.listRow, { id: probe.id, label: probe.label, note: probe.note }));
      }
      lines.push(fill(TEXT.listUsage, { prefix: p }));
      return await sock.sendMessage(jid, { text: lines.join('\n') }, { quoted: m });
    }

    const probe = first ? getBarProbe(first) : BAR_PROBES[0];
    if (!probe) {
      return await sock.sendMessage(jid, {
        text: fill(TEXT.unknownProbe, { id: first, ids: BAR_PROBES.map((b) => b.id).join(', ') }),
      }, { quoted: m });
    }

    const resolved = resolveBarProbe(probe, rest);

    try {
      const generated = generateWAMessageFromContent(jid, buildBarCarrier({
        bar: resolved.bar,
        buttons: resolved.buttons,
      }), { ...(sock.user?.id ? { userJid: sock.user.id } : {}) });

      await sock.relayMessage(jid, generated.message, { messageId: generated.key.id });
    } catch (err) {
      return await sock.sendMessage(jid, {
        text: fill(TEXT.refused, { error: err.message }),
      }, { quoted: m });
    }

    const slots = barSlots(resolved.bar);
    await sock.sendMessage(jid, {
      text: [
        fill(TEXT.sent, { label: resolved.label }),
        fill(TEXT.slots, { slots: slots.length ? slots.join(', ') : TEXT.noSlots }),
        fill(TEXT.bytes, { bytes: Buffer.byteLength(resolved.bar, 'utf8') })
          + (resolved.buttons.length ? fill(TEXT.buttonsSuffix, { count: resolved.buttons.length }) : ''),
      ].join('\n'),
    }, { quoted: m });
  },
};
