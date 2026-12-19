import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { withReactionStatus} from '../../lib/cosmetics.js';
import { richTableCard, actionCard} from '../../lib/interactiveKit.js';
import { asciiBuilder} from '../../ui/asciiBuilder.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Get JID and metadata for current chat or a WhatsApp Channel link.',
  failed: 'Could not fetch channel info: Channel link could not be resolved.',
  message: 'Unknown',
  message2: 'Channel Name',
  message3: 'Channel JID',
  message4: 'Subscribers',
  message5: 'Verified',
  message6: '✅ Yes',
  message7: '❌ No',
  message8: 'Created',
  title: '📡 CHANNEL METADATA',
  message9: 'Field',
  message10: 'Value',
  footer: 'JID: {channelJid}',
  message11: 'Group',
  message12: 'Channel / Newsletter',
  message13: 'Broadcast List',
  message14: 'Private / DM',
  message15: 'Chat Type',
  message16: 'Chat JID',
  message17: 'Your JID',
  message18: 'Your Number',
  message19: 'hidden (LID)',
  message20: 'Group ID',
  message21: 'Group Name',
  message22: 'Members',
  title2: '🆔 CHAT ID INFO',
};

const CHANNEL_RE = /(?:whatsapp\.com\/channel\/|newsletter\/)([\w-]+)/i;

export default {
  name: 'checkchid',
  aliases: ['channelid', 'chid', 'chatid'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    await withReactionStatus(m, async () => {
      const link = args[0];

      if (link && CHANNEL_RE.test(link)) {
        let resolved;
        if (typeof sock.newsletterResolve === 'function') {
          try {
            resolved = await sock.newsletterResolve(link);
          } catch (_) {}
        }
        if (!resolved?.jid) {
          try {
            const match = link.match(CHANNEL_RE);
            if (match && typeof sock.newsletterMetadata === 'function') {
              const metadata = await sock.newsletterMetadata('INVITE', match[1]);
              if (metadata?.id) resolved = { jid: metadata.id, metadata };
            }
          } catch (_) {}
        }
        if (resolved?.jid && !resolved.metadata) {
          try {
            resolved = {
              ...resolved,
              metadata: await sock.newsletterMetadata('jid', resolved.jid),
            };
          } catch (_) {}
        }
        if (!resolved?.jid || !resolved.metadata) {
          return await m.reply.error(TEXT.failed);
        }

        const meta = resolved.metadata;
        const thread = meta.thread_metadata || meta;
        const channelName = thread.name?.text || thread.name || TEXT.message;
        const channelJid = meta.id || resolved.jid;
        const subscriberCount = meta.subscriberCount ?? meta.subscribers ?? thread.subscribers_count;
        const verified = meta.verification || thread.verification;
        const creationTime = meta.creationTime || meta.creation_time || thread.creation_time;

        const rows = [
          [TEXT.message2, channelName],
          [TEXT.message3,  channelJid || 'N/A'],
          [TEXT.message4,  subscriberCount != null ? String(subscriberCount) : 'N/A'],
          [TEXT.message5,     verified === 'VERIFIED' ? TEXT.message6 : TEXT.message7],
          [TEXT.message8,      creationTime ? new Date(Number(creationTime) * 1000).toDateString() : 'N/A'],
        ];

        try {
          await richTableCard(sock, m.from, {
            title:   TEXT.title,
            headers: [TEXT.message9, TEXT.message10],
            rows,
            footer:  fill(TEXT.footer, { channelJid }),
          }, { quoted: m });

                    return;
        } catch (err) {
          console.warn('[checkchid] Tier 1 (channel) failed:', err.message);
          const { replyTable } = await import('../../lib/cosmetics.js');
          return await replyTable(m, sock, { caption: TEXT.title, rows, footer: fill(TEXT.footer, { channelJid }) });
        }
      }

      const jid      = m.from;
      const chatType = jid.endsWith('@g.us')      ? TEXT.message11
                     : jid.endsWith('@newsletter') ? TEXT.message12
                     : jid.endsWith('@broadcast')  ? TEXT.message13
                     :                               TEXT.message14;

      const senderJid = m.sender;
      const senderId = await resolveDisplayIdentity(sock, senderJid, m.isGroup ? m.from : null);
      const senderNum = senderId.number || null;

      const rows = [
        [TEXT.message15,   chatType],
        [TEXT.message16,    jid],
        [TEXT.message17,    senderJid],
        [TEXT.message18, senderNum ? `+${senderNum}` : TEXT.message19],
      ];

      if (jid.endsWith('@g.us')) {
        rows.push([TEXT.message20, jid.split('@')[0]]);
        try {
          const gMeta = await sock.groupMetadata(jid);
          if (gMeta?.subject) rows.push([TEXT.message21, gMeta.subject]);
          if (gMeta?.participants) rows.push([TEXT.message22, String(gMeta.participants.length)]);
        } catch (_) {}
      }

      if (jid.endsWith('@newsletter')) {
        try {
          const nMeta = await sock.newsletterMetadata('jid', jid);
          const thread = nMeta?.thread_metadata || nMeta || {};
          const channelName = thread.name?.text || thread.name;
          const subscriberCount = nMeta?.subscriberCount ?? nMeta?.subscribers ?? thread.subscribers_count;
          if (channelName) rows.push([TEXT.message2, channelName]);
          if (subscriberCount != null) rows.push([TEXT.message4, String(subscriberCount)]);
        } catch (_) {}
      }

      try {
        await richTableCard(sock, m.from, {
          title:   TEXT.title2,
          headers: [TEXT.message9, TEXT.message10],
          rows,
          footer:  chatType,
        }, { quoted: m });

        return;
      } catch (err) {
        console.warn('[checkchid] Tier 1 failed:', err.message);
        const text = asciiBuilder.box(TEXT.title2, rows.map(([k, v]) => `${k.padEnd(12)}: ${v}`));
        await m.reply(text);
      }
    });
  },
};
