import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Views WhatsApp Status updates from contacts.",
  onlyBotOwnerCan: "Only the bot owner can view status updates.",
  noContactsFoundTry: "No contacts found. Try `.viewstatus @234...` for a specific contact.",
  statusContacts: `*Status Contacts*

`,
  nameLid: `• {name}{lid}
`,
  usePrefixViewstatusNumber: "\nUse `{prefix}viewstatus @number` to fetch status for a specific contact.",
  noStatusUpdatesFound: "No status updates found for the given contacts.",
  statusUpdates: `*Status Updates*

`,
  usagePrefixViewstatusList: "Usage:\n• `{prefix}viewstatus` — List contacts\n• `{prefix}viewstatus @234...` — Fetch specific status",
  failedFetchStatusError: "Failed to fetch status: {error}",
  noStatusSet: "No status set",
};

export default {
  name: 'viewstatus',
  aliases: ['vs', 'statuslist', 'fetchstatus'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 5000,

  execute: async ({ sock, m, args, prefix, isOwner }) => {
    const p = prefix || '.';

    if (!isOwner) {
      return await m.reply.error(TEXT.onlyBotOwnerCan);
    }

    const input = (args[0] || '').toLowerCase();

    // Parse target JIDs from @mentions
    const jids = [];
    let match;
    const jidPattern = /@(\d{6,})/g;
    while ((match = jidPattern.exec(args.join(' '))) !== null) {
      jids.push(`${match[1]}@s.whatsapp.net`);
    }

    await withReactionStatus(m, async () => {
      try {
        if (input === 'list' || (!input && jids.length === 0)) {
          // List mode — fetch status for recent contacts
          // We can't easily enumerate all contacts with status,
          // but we can show contacts from the store
          const contacts = sock.contacts || {};
          const contactList = Object.entries(contacts)
            .filter(([jid]) => jid.endsWith('@s.whatsapp.net'))
            .slice(0, 20);

          if (contactList.length === 0) {
            return await m.reply.error(TEXT.noContactsFoundTry);
          }

          let text = TEXT.statusContacts;
          for (const [jid, info] of contactList) {
            const name = info?.name || info?.notify || (String(jid).endsWith('@lid') ? 'hidden account' : jid.split('@')[0]);
            text += fill(TEXT.nameLid, { name: name, lid: String(jid).endsWith('@lid') ? '' : `\n  ${jid}` });
          }
          text += fill(TEXT.usePrefixViewstatusNumber, { prefix: p });
          await m.reply(text, { contextInfo: buildEnrichedContextInfo() });
        } else if (jids.length > 0) {
          // Fetch status for specific contacts
          const results = await sock.fetchStatus(...jids);

          if (!results || results.length === 0) {
            return await m.reply.error(TEXT.noStatusUpdatesFound);
          }

          let text = TEXT.statusUpdates;
          for (const entry of results) {
            const name = entry?.name || (String(entry?.jid || '').endsWith('@lid') ? 'hidden account' : entry?.jid?.split('@')[0]) || 'Unknown';
            const status = entry?.status || TEXT.noStatusSet;
            text += `*${name}*\n${status}\n\n`;
          }
          await m.reply(text, { contextInfo: buildEnrichedContextInfo() });
        } else {
          return await m.reply.error(
            fill(TEXT.usagePrefixViewstatusList, { prefix: p })
          );
        }
      } catch (err) {
        await m.reply.error(fill(TEXT.failedFetchStatusError, { error: err.message }));
      }
    });
  }
};
