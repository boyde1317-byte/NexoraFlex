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
  description: 'Delete your message for everyone, or another message for you. Reply to it and send .del',
  cooldown: 3000,
  execute: async ({ sock, m }) => {
    if (!m.quoted) {
      return await m.reply.error(
        'Reply to the message you want deleted and send `.del` again.'
      );
    }

    const qKey = m.quoted.key || {};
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
        return; // silent success — the deletion IS the confirmation
      }

      // Someone else's message — delete it only from this session's view.
      // chatModify is WhatsApp's delete-for-me operation; using sendMessage
      // with { delete: qKey } here would attempt a delete-for-everyone and
      // require the bot to be a group admin.
      const stored = sock.opts?.messageStore?.get(m.from)?.get(qKey.id);
      const timestamp = Number(
        stored?.messageTimestamp
        ?? m.quoted?.timestamp
        ?? Math.floor((m.timestamp || Date.now()) / 1000)
      );

      if (typeof sock.chatModify !== 'function') {
        return await m.reply.error('Delete for me is not supported by this WhatsApp connection.');
      }

      await sock.chatModify({
        deleteForMe: {
          deleteMedia: false,
          key: {
            remoteJid: qKey.remoteJid || m.from,
            fromMe: false,
            id: qKey.id,
            ...(qKey.participant ? { participant: qKey.participant } : {}),
          },
          timestamp,
        },
      }, m.from);
      // silent success — the local deletion is the confirmation
    } catch (err) {
      await m.reply.error(`Delete failed: ${err.message || 'message may be too old to delete for everyone'}`);
    }
  },
};
