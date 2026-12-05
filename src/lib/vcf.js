/**
 * vcf.js — vCard 3.0 export for group member contact files.
 *
 * WhatsApp's own "export contacts" file is a plain stream of VCARD 3.0 blocks,
 * one per member, with a `waid` parameter on the TEL line. That parameter is
 * the whole trick: an importer that understands it links the new contact to
 * the WhatsApp account that already exists on the phone instead of creating a
 * second, number-only duplicate. Google Contacts, iOS Contacts and WhatsApp
 * all honour it, and the `type=CELL` next to it keeps a plain Android importer
 * happy as well.
 *
 * Lines end in CRLF because RFC 2426 says so and a few importers reject the
 * whole file outright when they get bare LF.
 */

const CRLF = '\r\n';

/** Escape a value for a vCard text field (RFC 2426 §4). */
export function escapeVCardValue(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** Digits only — both `waid` and TEL want the bare international number. */
export function normalizePhone(number) {
  return String(number ?? '').replace(/[^0-9]/g, '');
}

/** A group subject is user text; strip what a file name or header rejects. */
export function sanitizeFileName(name, fallback = 'contacts') {
  const cleaned = String(name ?? '')
    .replace(/[\\/:*?"<>|\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);

  return cleaned || fallback;
}

/**
 * Build a vCard 3.0 stream.
 *
 * Contacts without a usable number are dropped rather than written with LID
 * digits: a LID looks exactly like a phone number (15-20 opaque digits) but is
 * just an account pointer, so importing one would create a contact that can
 * never be called. Duplicates are collapsed by number.
 *
 * @param {Array<{name?: string, number: string}>} contacts
 * @returns {{vcf: string, count: number, skipped: number}}
 */
export function buildVCards(contacts = []) {
  const seen = new Set();
  const cards = [];
  let skipped = 0;

  for (const contact of contacts) {
    const number = normalizePhone(contact?.number);

    if (number.length < 7 || seen.has(number)) {
      skipped++;
      continue;
    }

    seen.add(number);

    const name = String(contact?.name || '').trim() || `+${number}`;

    cards.push(
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `N:;${escapeVCardValue(name)};;;`,
        `FN:${escapeVCardValue(name)}`,
        `TEL;type=CELL;type=VOICE;waid=${number}:+${number}`,
        'END:VCARD',
      ].join(CRLF)
    );
  }

  return {
    vcf: cards.length ? `${cards.join(CRLF)}${CRLF}` : '',
    count: cards.length,
    skipped,
  };
}
