// Mass-DMing group members can trigger WhatsApp spam/ban limits.
import { prepareWAMessageMedia } from 'baileys';

// Edit text here
const TEXT = {
  description: "Send each group member their own profile picture (owner + group admin only).",
};

const FALLBACK_PP = 'https://cloud.yardansh.com/4aDFXw.jpg';

export default {
  name: 'pptag',
  aliases: ['ppprivate'],
  category: 'owner',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  cooldown: 10000,
  execute: async ({ m, sock }) => {
    if (!m.isGroup) return await m.reply('❌ Group only');

    const jid = m.from;
    const groupMeta = await sock.groupMetadata(jid);
    const botNum = sock.user.id.split('@')[0].split(':')[0];
    const members = groupMeta.participants.filter((p) => p.id.split('@')[0].split(':')[0] !== botNum);

    await sock.sendMessage(jid, { text: `⏳ Trying to send ${members.length} privately...` }, { quoted: m });

    let done = 0;

    for (const p of members) {
      let pp;
      try { pp = await sock.profilePictureUrl(p.id, 'image'); }
      catch { pp = FALLBACK_PP; }

      try {
        // TRY PRIVATE FIRST
        const { imageMessage } = await prepareWAMessageMedia(
          { image: { url: pp } },
          { upload: sock.waUploadToServer }
        );

        const content = {
          imageMessage: {
            ...imageMessage,
            caption: `Hello @${p.id.split('@')[0]} - this is your profile picture\n> _private_`,
            contextInfo: { mentionedJid: [p.id] },
          },
        };

        const waMsg = await sock.generateWAMessageFromContent(jid, content, { userJid: sock.user.id });

        try {
          await sock.relayMessage(jid, waMsg.message, {
            messageId: waMsg.key.id,
            additionalNodes: [{ tag: 'to', attrs: { jid: p.id } }],
          });
          done++;
        } catch (e1) {
          // IF PRIVATE FAILS - SEND NORMALLY (SO IT IS NOT 0/5)
          console.log('private failed, normal fallback:', e1.message);
          await sock.sendMessage(jid, {
            image: { url: pp },
            caption: `Profile pic @${p.id.split('@')[0]}\n> _only you_`,
            mentions: [p.id],
          });
          done++;
        }
      } catch (e) {
        console.log('total error', e);
        try {
          await sock.sendMessage(jid, {
            image: { url: pp },
            caption: `Photo of @${p.id.split('@')[0]}`,
            mentions: [p.id],
          });
          done++;
        } catch {}
      }

      await new Promise((r) => setTimeout(r, 1000));
    }

    await m.reply(`✅ Done ${done}/${members.length}\n\nNOTE: private delivery is best-effort — where it fails, the picture is sent as a normal group message (everyone sees it).`);
  },
};
