/**
 * vcf.js — export every member of this group as a .vcf contact file.
 *
 * Reply with the file, import it in the phone's contacts app, and the whole
 * group lands in the address book linked to the WhatsApp accounts that are
 * already there (the `waid` parameter does that, see src/lib/vcf.js).
 *
 * Numbers come straight from the group metadata's `phoneNumber` attribute,
 * with a local LID → PN mapping as the fallback. Deliberately no USync call
 * per member: the identity helper fetches a username one member at a time,
 * which is fine for a tag-all of thirty people and a rate-limit trap for a
 * group of five hundred.
 *
 * Members who hide their number are skipped, never written with LID digits,
 * because those digits import as a contact that can never be called.
 */
import { resolvePhoneJid } from '../../core/serializer.js';
import { buildVCards, normalizePhone, sanitizeFileName } from '../../lib/vcf.js';

/** Best-effort real number for one participant node. Never throws. */
async function resolveMemberNumber(sock, participant) {
  const fromMeta = normalizePhone(participant?.phoneNumber || participant?.pn);

  if (fromMeta) return fromMeta;

  const id = String(participant?.id || participant?.jid || '');

  if (id.endsWith('@s.whatsapp.net')) {
    return normalizePhone(id.split('@')[0].split(':')[0]);
  }

  if (id.endsWith('@lid')) {
    try {
      const mapped = await resolvePhoneJid(sock, id);

      if (String(mapped).endsWith('@s.whatsapp.net')) {
        return normalizePhone(String(mapped).split('@')[0].split(':')[0]);
      }
    } catch (_) {
      // no mapping stored for this LID yet — treat as hidden
    }
  }

  return '';
}

export default {
  name: 'vcf',
  aliases: ['vcard', 'savecontacts', 'exportcontacts'],
  category: 'group',
  description: 'Saves every group member as a .vcf contact file you can import.',
  permissions: { groupOnly: true, admin: true },
  cooldown: 15000,
  execute: async ({ sock, m }) => {
    let meta = null;

    try {
      meta = typeof m.getGroupMetadata === 'function' ? await m.getGroupMetadata() : await sock.groupMetadata(m.from);
    } catch (_) {
      meta = null;
    }

    if (!meta?.participants?.length) {
      return m.reply.error('Could not read this group’s member list.');
    }

    const participants = meta.participants;
    const contacts = [];

    for (const participant of participants) {
      const number = await resolveMemberNumber(sock, participant);
      const name = participant?.notify || participant?.name || participant?.pushName || '';

      contacts.push({ number, name });
    }

    const { vcf, count } = buildVCards(contacts);

    if (!count) {
      return m.reply.error('No member numbers could be resolved in this group.');
    }

    const hidden = participants.length - count;
    const subject = meta.subject || 'group';

    const caption = [
      '📇 *GROUP CONTACTS*',
      '',
      `• Group    : ${subject}`,
      `• Contacts : ${count} of ${participants.length}`,
      hidden ? `• Skipped  : ${hidden} (hidden number or duplicate)` : null,
      '',
      '_Import the file to add everyone to your address book._',
    ]
      .filter(Boolean)
      .join('\n');

    await sock.sendMessage(
      m.from,
      {
        document: Buffer.from(vcf, 'utf8'),
        fileName: `${sanitizeFileName(subject)}.vcf`,
        mimetype: 'text/vcard',
        caption,
      },
      { quoted: m }
    );
  },
};
