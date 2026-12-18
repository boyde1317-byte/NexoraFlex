// No per-member USync (rate-limit trap in big groups); members who hide
// their number are skipped, never written with LID digits.
import { resolvePhoneJid } from '../../core/serializer.js';
import { buildVCards, normalizePhone, sanitizeFileName } from '../../lib/identity.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Saves every group member as a .vcf contact file you can import.',
  failed: 'Could not read this group’s member list.',
  empty: 'No member numbers could be resolved in this group.',
  caption: '📇 *GROUP CONTACTS*',
  caption2: '• Group    : {subject}',
  caption3: '• Contacts : {count} of {length}',
  caption4: '• Skipped  : {hidden} (hidden number or duplicate)',
  caption5: '_Import the file to add everyone to your address book._',
};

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
  description: TEXT.description,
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
      return m.reply.error(TEXT.failed);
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
      return m.reply.error(TEXT.empty);
    }

    const hidden = participants.length - count;
    const subject = meta.subject || 'group';

    const caption = [
      TEXT.caption,
      '',
      fill(TEXT.caption2, { subject }),
      fill(TEXT.caption3, { count, length: participants.length }),
      hidden ? fill(TEXT.caption4, { hidden }) : null,
      '',
      TEXT.caption5,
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
