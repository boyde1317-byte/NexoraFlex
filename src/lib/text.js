import fs from 'fs';
import path from 'path';

// --- smallcaps (Q/X have no Unicode smallcap; they fall back to lowercase) ---

const SMALLCAPS_MAP = {
  a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ғ',
  g: 'ɢ', h: 'ʜ', i: 'ɪ', j: 'ᴊ', k: 'ᴋ', l: 'ʟ',
  m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'q',  r: 'ʀ',
  s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x',
  y: 'ʏ', z: 'ᴢ',
};

export function toSmallcaps(text) {
  if (!text || typeof text !== 'string') return text;

  let result = '';
  for (const ch of text) {
    const lower = ch.toLowerCase();
    // Only map a-z; everything else passes through
    if (lower >= 'a' && lower <= 'z') {
      result += SMALLCAPS_MAP[lower] ?? lower;
    } else {
      result += ch;
    }
  }
  return result;
}

// --- fancy fonts (alphabets generated from Unicode base offsets) ---

/* Build a 26-char alphabet from a base codepoint, applying exceptions. */
function alphabet(base, exceptions = {}) {
  let out = '';
  for (let i = 0; i < 26; i++) {
    out += String.fromCodePoint(exceptions[i] ?? base + i);
  }
  return out;
}

/* Digit strings: pass-through when no digit alphabet exists. */
const PLAIN_DIGITS = '0123456789';

/* Digit sets for the math blocks (all continuous). */
function digitsFrom(start, count = 10) {
  return Array.from({ length: count }, (_, i) => String.fromCodePoint(start + i)).join('');
}

const BOLD = {
  upper: alphabet(0x1d400),
  lower: alphabet(0x1d41a),
  digits: digitsFrom(0x1d7ce),
};

const SERIF_ITALIC = {
  upper: alphabet(0x1d434),
  lower: alphabet(0x1d44e, { 7: 0x210e }), // italic h → U+210E PLANCK
  digits: PLAIN_DIGITS,
};

const BOLD_SANS = {
  upper: alphabet(0x1d5d4),
  lower: alphabet(0x1d5ee),
  digits: digitsFrom(0x1d7ec),
};

const BOLD_SCRIPT = {
  upper: alphabet(0x1d4d0),
  lower: alphabet(0x1d4ea),
  digits: PLAIN_DIGITS,
};

const BOLD_FRAKTUR = {
  upper: alphabet(0x1d56c),
  lower: alphabet(0x1d586),
  digits: PLAIN_DIGITS,
};

const DOUBLE_STRUCK = {
  upper: alphabet(0x1d538, { 2: 0x2102, 7: 0x210d, 13: 0x2115, 15: 0x2119, 16: 0x211d, 17: 0x211a, 25: 0x2124 }),
  lower: alphabet(0x1d552),
  digits: digitsFrom(0x1d7d8),
};

const MONOSPACE = {
  upper: alphabet(0x1d670),
  lower: alphabet(0x1d68a),
  digits: digitsFrom(0x1d7f6),
};

const FULLWIDTH = {
  upper: alphabet(0xff21),
  lower: alphabet(0xff41),
  digits: digitsFrom(0xff10),
};

const CIRCLED = {
  upper: alphabet(0x24b6),
  lower: alphabet(0x24d0),
  digits: '⓪①②③④⑤⑥⑦⑧⑨',
};

/* Negative squared: uppercase only — lowercase maps up first. */
const OUTLINED = {
  upper: alphabet(0x1f170),
  lower: alphabet(0x1f170), // applied after uppercasing
  digits: PLAIN_DIGITS,
  upperOnly: true,
};

/* Small caps: no Unicode block — curated table (missing letters pass
 * through as plain lowercase, which reads fine at WhatsApp sizes). */
const SMALL_CAPS = {
  upper: 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘQʀꜱᴛᴜᴠᴡxʏᴢ',
  lower: 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘQʀꜱᴛᴜᴠᴡxʏᴢ',
  digits: PLAIN_DIGITS,
};

export const FANCY_FONTS = [
  { id: 'serif',    label: 'Bold Serif',   emoji: '🅱️', alpha: BOLD },
  { id: 'sans',     label: 'Bold Sans',    emoji: '🖊️', alpha: BOLD_SANS },
  { id: 'italics',  label: 'Serif Italic', emoji: '🌊', alpha: SERIF_ITALIC },
  { id: 'script',   label: 'Script',       emoji: '✒️', alpha: BOLD_SCRIPT },
  { id: 'gothic',   label: 'Gothic',       emoji: '⛓️', alpha: BOLD_FRAKTUR },
  { id: 'double',   label: 'Double-Struck', emoji: '🏛️', alpha: DOUBLE_STRUCK },
  { id: 'fmono',    label: 'Tech Mono',    emoji: '⌨️', alpha: MONOSPACE },
  { id: 'smallcaps', label: 'Small Caps',  emoji: '🔬', alpha: SMALL_CAPS },
  { id: 'fullwidth', label: 'Fullwidth',   emoji: '🀄', alpha: FULLWIDTH },
  { id: 'circled',  label: 'Circled',      emoji: '⭕', alpha: CIRCLED },
  { id: 'outlined', label: 'Outlined',     emoji: '🆔', alpha: OUTLINED },
];

const byId = Object.fromEntries(FANCY_FONTS.map((f) => [f.id, f.alpha]));

export function toFancy(styleId, text) {
  const alpha = byId[styleId];
  if (!alpha) return text;
  // Spread first: the math-block letters are astral (surrogate pairs), and
  // plain str[i] indexing would split them in half at the UTF-16 seam.
  const U = [...alpha.upper], L = [...alpha.lower], D = [...alpha.digits];
  let upperMap = {}, lowerMap = {}, digitMap = {};
  for (let i = 0; i < 26; i++) {
    upperMap[String.fromCharCode(65 + i)] = U[i];
    lowerMap[String.fromCharCode(97 + i)] = L[i];
  }
  for (let i = 0; i < 10; i++) digitMap[String(i)] = D[i];

  return [...text].map((ch) => {
    if (digitMap[ch]) return digitMap[ch];
    if (lowerMap[ch]) return lowerMap[ch];
    if (upperMap[ch]) return upperMap[ch];
    return ch;
  }).join('');
}

// --- formatting / fs walk ---

export function formatDuration(ms) {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

export function formatUptime(seconds) {
  const d = Math.floor(seconds / (3600 * 24));
  const h = Math.floor((seconds % (3600 * 24)) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const dDisplay = d > 0 ? `${d}d ` : "";
  const hDisplay = h > 0 ? `${h}h ` : "";
  const mDisplay = m > 0 ? `${m}m ` : "";
  const sDisplay = s > 0 ? `${s}s` : "";
  return dDisplay + hDisplay + mDisplay + sDisplay || "0s";
}

export function formatSize(bytes) {
  if (!bytes) return '—';
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(1)} MB`;
}

export function walkDirSync(dir, fileList = []) {
  if (!fs.existsSync(dir)) return fileList;
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      walkDirSync(filePath, fileList);
    } else {
      fileList.push(filePath);
    }
  }
  return fileList;
}

// --- display name / mentions ---

// Push name for a JID; falls back to the JID local part with any
// device suffix (:0, :1, ...) stripped, so LIDs read as a clean number.
export async function getDisplayName(sock, jid) {
  try {
    const contact = await sock.onWhatsApp(jid.split('@')[0]);
    return contact?.[0]?.notify || jid.split('@')[0].split(':')[0];
  } catch {
    return jid.split('@')[0].split(':')[0];
  }
}

/**
 * Resolve an outgoing mention to a phone-number JID when WhatsApp supplied an
 * opaque LID. Visible text should use the phone number, while `mentions` must
 * use the same resolved JID so the label and notification target agree.
 */
function normaliseJid(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const at = raw.lastIndexOf('@');
  const domain = at >= 0 ? raw.slice(at) : '@s.whatsapp.net';
  const user = (at >= 0 ? raw.slice(0, at) : raw).split(':')[0];
  return `${user}${domain}`;
}

export async function resolveMentionJid(sock, jid, groupJid) {
  const norm = normaliseJid(jid);
  if (!norm || !norm.endsWith('@lid')) return norm;

  try {
    const metadata = groupJid ? await sock?.groupMetadata(groupJid) : null;
    const participant = metadata?.participants?.find((p) =>
      normaliseJid(p?.id) === norm || normaliseJid(p?.lid) === norm
    );
    const phone = participant?.phoneNumber || participant?.phone_number;
    if (phone) return normaliseJid(String(phone).includes('@') ? phone : `${phone}@s.whatsapp.net`);
  } catch (_) {
    // Fall through to the socket's session mapping.
  }

  try {
    const mapped = await sock?.signalRepository?.lidMapping?.getPNForLID(norm);
    const phone = typeof mapped === 'string' ? mapped : (mapped?.pn || mapped?.jid || mapped?.id || '');
    if (phone) return normaliseJid(phone);
  } catch (_) {
    // A fresh session may not have this mapping yet; retain the valid LID.
  }

  return norm;
}

export function mentionLabel(jid) {
  const norm = normaliseJid(jid);
  // A LID is opaque — never print its digits; the mention still highlights them.
  if (norm.endsWith('@lid')) return '@member';
  return `@${norm.split('@')[0]}`;
}

// --- fuzzy command matching ---

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let prev = new Array(b.length + 1);
  let curr = new Array(b.length + 1);

  for (let i = 0; i <= b.length; i++) prev[i] = i;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,        // deletion
        curr[j - 1] + 1,    // insertion
        prev[j - 1] + cost  // substitution
      );
    }
    // Swap arrays
    [prev, curr] = [curr, prev];
  }

  return prev[b.length];
}

export function suggestCommand(input, candidates, maxDistance = 2) {
  let bestMatch = null;
  let bestDistance = maxDistance + 1;

  for (const candidate of candidates) {
    // Fast path: prefix match (e.g. "hel" → "help")
    if (candidate.startsWith(input) && candidate.length - input.length <= 2) {
      return candidate;
    }

    const dist = levenshtein(input, candidate);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestMatch = candidate;
    }
  }

  return bestDistance <= maxDistance ? bestMatch : null;
}

// --- deadline ---

// One wall-clock budget shared by every hop of a command, so stacked
// per-hop timeouts cannot stretch a failure over minutes:
//   const deadline = startDeadline(45000);
//   await fetch(url, { signal: AbortSignal.timeout(deadline.left(12000)) });

/** Floor for a single hop: below this, aborting mid-flight is noise, not a signal. */
const MIN_HOP_MS = 1500;

export function startDeadline(budgetMs = 45000) {
  const total = Number.isFinite(budgetMs) && budgetMs > 0 ? budgetMs : 45000;
  const endsAt = Date.now() + total;

  return {
    total,
    /** Milliseconds left before the command's budget is gone (never negative). */
    remaining: () => Math.max(0, endsAt - Date.now()),
    expired: () => Date.now() >= endsAt,
    elapsed: () => total - Math.max(0, endsAt - Date.now()),
    /**
     * Timeout for one hop: the hop's own preference, clamped to what is left.
     * Returns MIN_HOP_MS when the budget is gone so a caller that ignores
     * expired() still cannot hang forever.
     */
    left: (hopMs = 15000) => Math.max(MIN_HOP_MS, Math.min(hopMs, endsAt - Date.now())),
    /** Throw once the budget is spent, naming the stage that ran out. */
    assert: (stage) => {
      if (Date.now() >= endsAt) {
        throw new Error(`gave up after ${Math.round(total / 1000)}s (${stage} was still not done) — try again in a minute`);
      }
    },
  };
}
