
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Delete a message for everyone. Reply to it and send .del2',
  replyHint: 'Reply to the message you want to delete with the caption {prefix}del2',
  failed: 'Delete failed: {value}',
  note: 'message may be too old to delete for everyone',
};
/**
 * del2.js — .del2 — delete a replied-to message for everyone.
 *
 * Ported from LUNA MD plugins/tools-delete.js (command del/delete).
 * Named del2 because NEXORA MD already ships .del (src/plugins/group/
 * del.js) — this is the separate LUNA variant of the same job.
 *
 * Differences from the LUNA original:
 *   - Group/admin gating via permissions: { groupOnly: true, admin: true,
 *     botAdmin: true } instead of the LUNA isAdmin/isBotAdmin + global
 *     dfail checks. The dispatcher enforces the gates.
 *   - Own-message delete uses m.quoted.key (fromMe + id), matching the
 *     house del.js shape; other-member delete reads participant + stanza
 *     id from m.quoted.key instead of digging into
 *     m.message.extendedTextMessage.contextInfo.
 *   - m.chat -> m.from; all strings English, branded NEXORA MD.
 */
export default {
  name: 'del2',
  aliases: [],
  category: 'group',
  description: TEXT.description,
  cooldown: 3000,
  permissions: { groupOnly: true, admin: true, botAdmin: true },
  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';
    if (!m.quoted) {
      return await m.reply(fill(TEXT.replyHint, { prefix: p }));
    }

    const qKey = m.quoted.key || {};
    try {
      if (qKey.fromMe) {
        await sock.sendMessage(m.from, {
          delete: { remoteJid: m.from, fromMe: true, id: qKey.id },
        }, { quoted: m });
        return; // silent success — the deletion IS the confirmation
      }

      await sock.sendMessage(m.from, {
        delete: {
          remoteJid: m.from,
          fromMe: false,
          id: qKey.id,
          participant: qKey.participant,
        },
      }, { quoted: m });
    } catch (err) {
      await m.reply.error(fill(TEXT.failed, { value: err.message || TEXT.note }));
    }
  },
};
