
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Delete your message for everyone, or another message for you. Reply to it and send .del',
  replyHint: 'Reply to the message you want deleted and send `{prefix}del` again.',
  error: 'Delete for me is not supported by this WhatsApp connection.',
  failed: 'Delete failed: {value}',
  note: 'message may be too old to delete for everyone',
};
/**
 * @file src/plugins/group/del.js
 *
 * .del (delete) — reply to a message and delete it for everyone.
 *
 *  • Replying to one of the BOT's messages → deleted outright (deleting
 *    your own messages needs no privileges). Works in groups and DMs.
 *  • Replying to a MEMBER's message → delete it only for the current user.
 *    This does not require the bot to be a group admin.
 *  • There is intentionally no sender/admin gate: members may clean up their
 *    own messages, and may locally hide someone else's message.
 */
export default {
  name: 'del',
  aliases: ['delete'],
  category: 'group',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ sock, m , prefix }) => {
    const p = prefix || '.';
    if (!m.quoted) {
      return await m.reply.error(
        fill(TEXT.replyHint, { prefix: p })
      );
    }

    const qKey = m.quoted.key || {};
    const deleteCommand = async () => {
      try {
        if (m.key?.fromMe) {
          await sock.sendMessage(m.from, { delete: { remoteJid: m.from, fromMe: true, id: m.key.id } });
        } else if (typeof sock.chatModify === 'function') {
          await sock.chatModify({ deleteForMe: { deleteMedia: false,
            key: { remoteJid: m.from, fromMe: false, id: m.key.id, ...(m.key.participant ? { participant: m.key.participant } : {}) },
            timestamp: Math.floor((m.timestamp || Date.now()) / 1000) } }, m.from);
        }
      } catch {}
    };
    const isBotMessage = qKey.fromMe === true;
    try {
      if (isBotMessage) {
        // Own message — remoteJid + fromMe + id is the proven delete shape.
        await sock.sendMessage(m.from, {
          delete: {
            remoteJid: m.from,
            fromMe: true,
            id: qKey.id,
          },
        }, { quoted: m });
        await deleteCommand();
        return;
      }

      // Someone else's message — delete for everyone (admin shape, as .del2),
      // fall back to delete-for-me if that fails.
      try {
        // Raw REVOKE protocol message — sendMessage delete sometimes no-ops
        // on LID participant keys.
        await sock.relayMessage(m.from, {
          protocolMessage: {
            key: { remoteJid: m.from, fromMe: false, id: qKey.id, participant: qKey.participant },
            type: 0,
          },
        }, {});
      } catch {
        const stored = sock.opts?.messageStore?.get(m.from)?.get(qKey.id);
        const timestamp = Number(stored?.messageTimestamp ?? m.quoted?.timestamp ?? Math.floor((m.timestamp || Date.now()) / 1000));
        if (typeof sock.chatModify !== 'function') throw new Error(TEXT.error);
        await sock.chatModify({ deleteForMe: { deleteMedia: false,
          key: { remoteJid: qKey.remoteJid || m.from, fromMe: false, id: qKey.id, ...(qKey.participant ? { participant: qKey.participant } : {}) },
          timestamp } }, m.from);
      }
      await deleteCommand();
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { value: err.message || TEXT.note }));
    }
  },
};
