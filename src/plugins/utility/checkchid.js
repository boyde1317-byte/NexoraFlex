/**
 * checkchid.js — retrieve JID and metadata for current chat or a channel link.
 *
 * Results are shown in a richResponse table with actionCard follow-up buttons
 * for related lookup and group management commands.
 */
import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { withReactionStatus} from '../../lib/cosmetics.js';
import { richTableCard, actionCard} from '../../lib/interactiveKit.js';
import { asciiBuilder} from '../../ui/asciiBuilder.js';

const CHANNEL_RE = /(?:whatsapp\.com\/channel\/|newsletter\/)([\w-]+)/i;

export default {
  name: 'checkchid',
  aliases: ['channelid', 'chid', 'chatid'],
  category: 'utility',
  description: 'Get JID and metadata for current chat or a WhatsApp Channel link.',
  cooldown: 3000,
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    await withReactionStatus(m, async () => {
      const link = args[0];

      // ── Channel / newsletter link ────────────────────────────────────────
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
          return await m.reply.error('Could not fetch channel info: Channel link could not be resolved.');
        }

        const meta = resolved.metadata;
        const thread = meta.thread_metadata || meta;
        const channelName = thread.name?.text || thread.name || 'Unknown';
        const channelJid = meta.id || resolved.jid;
        const subscriberCount = meta.subscriberCount ?? meta.subscribers ?? thread.subscribers_count;
        const verified = meta.verification || thread.verification;
        const creationTime = meta.creationTime || meta.creation_time || thread.creation_time;

        const rows = [
          ['Channel Name', channelName],
          ['Channel JID',  channelJid || 'N/A'],
          ['Subscribers',  subscriberCount != null ? String(subscriberCount) : 'N/A'],
          ['Verified',     verified === 'VERIFIED' ? '✅ Yes' : '❌ No'],
          ['Created',      creationTime ? new Date(Number(creationTime) * 1000).toDateString() : 'N/A'],
        ];

        try {
          await richTableCard(sock, m.from, {
            title:   '📡 CHANNEL METADATA',
            headers: ['Field', 'Value'],
            rows,
            footer:  `JID: ${channelJid}`,
          }, { quoted: m });

                    return;
        } catch (err) {
          console.warn('[checkchid] Tier 1 (channel) failed:', err.message);
          const { replyTable } = await import('../lib/cosmetics.js');
          return await replyTable(m, sock, { caption: '📡 CHANNEL METADATA', rows, footer: `JID: ${channelJid}` });
        }
      }

      // ── Current chat ID info ─────────────────────────────────────────────
      const jid      = m.from;
      const chatType = jid.endsWith('@g.us')      ? 'Group'
                     : jid.endsWith('@newsletter') ? 'Channel / Newsletter'
                     : jid.endsWith('@broadcast')  ? 'Broadcast List'
                     :                               'Private / DM';

      const senderJid = m.sender;
      const senderId = await resolveDisplayIdentity(sock, senderJid, m.isGroup ? m.from : null);
      const senderNum = senderId.number || null;

      const rows = [
        ['Chat Type',   chatType],
        ['Chat JID',    jid],
        ['Your JID',    senderJid],
        ['Your Number', senderNum ? `+${senderNum}` : 'hidden (LID)'],
      ];

      if (jid.endsWith('@g.us')) {
        rows.push(['Group ID', jid.split('@')[0]]);
        try {
          const gMeta = await sock.groupMetadata(jid);
          if (gMeta?.subject) rows.push(['Group Name', gMeta.subject]);
          if (gMeta?.participants) rows.push(['Members', String(gMeta.participants.length)]);
        } catch (_) {}
      }

      if (jid.endsWith('@newsletter')) {
        try {
          const nMeta = await sock.newsletterMetadata('jid', jid);
          const thread = nMeta?.thread_metadata || nMeta || {};
          const channelName = thread.name?.text || thread.name;
          const subscriberCount = nMeta?.subscriberCount ?? nMeta?.subscribers ?? thread.subscribers_count;
          if (channelName) rows.push(['Channel Name', channelName]);
          if (subscriberCount != null) rows.push(['Subscribers', String(subscriberCount)]);
        } catch (_) {}
      }

      // ── Tier 1: richResponse table + copy/action card ────────────────────
      try {
        await richTableCard(sock, m.from, {
          title:   '🆔 CHAT ID INFO',
          headers: ['Field', 'Value'],
          rows,
          footer:  chatType,
        }, { quoted: m });

        return;
      } catch (err) {
        console.warn('[checkchid] Tier 1 failed:', err.message);
        const text = asciiBuilder.box('🆔 CHAT ID INFO', rows.map(([k, v]) => `${k.padEnd(12)}: ${v}`));
        await m.reply(text);
      }
    });
  },
};
