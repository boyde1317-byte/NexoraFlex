// Smart anti-spam: per-sender wave / duplicate / virtex detection.
// Tracking is keyed by chat+sender only, so a busy group with many
// people chatting can never trigger it — only one person flooding can.
import { fill } from '../../config/strings.js';

// Edit text here
const TEXT = {
  removed: '🚫 *Spam removed* — {user} sent a {reason} wave. {count} message(s) deleted from the start{reported}.',
  reportedPart: ', reported to WhatsApp',
  cannotKick: '⚠️ Spam deleted and reported, but {user} could not be removed (WhatsApp refused — creator, or the bot is not admin).',
};

export const SPAM_LIMITS = {
  waveCount: 8,        // messages in waveWindowMs = clear wave
  waveWindowMs: 10000,
  repeatCount: 18,     // messages in repeatWindowMs = repeated waves
  repeatWindowMs: 60000,
  duplicateCount: 4,   // same text repeated in duplicateWindowMs
  duplicateWindowMs: 30000,
  borderlineCount: 6,  // fast human: delete excess + strike only
  borderlineWindowMs: 8000,
  virtexLength: 10000,      // single text field
  virtexTotalLength: 12000, // all extracted text fields combined
  virtexLines: 500,
  shortDuplicateCount: 6,   // single char/emoji repeats (normal dupes: 4)
  maxDepth: 14,             // raw message nesting
  maxNodes: 2000,           // raw message object/array nodes scanned
  maxArray: 512,            // mentions/options/buttons in one array
  // Anticrash rules (from static payload-pack analysis 2026-12-23).
  // Every cap sits outside WhatsApp's own legit limits.
  maxForwardingScore: 1000, // legit forwarding caps far below this
  maxThumbnailBytes: 100 * 1024, // legit thumbnails are a few KB
  // Amount/price fields are usually minor units (cents): 1e9 minor is
  // 10,000,000 major — no legit chat payment/order comes close.
  maxAmount: 1e9,
  maxMentions: 256,         // mentionedJid (+ nonJid/group mentions)
  maxPollName: 1000,
  maxPollOptions: 12,
  maxPollOption: 500,
  maxVcard: 10000,
  maxContacts: 50,
  maxStickers: 100,         // stickerPack stickers count
  maxButtons: 10,           // interactive/nativeFlow buttons
  maxParamsJson: 10000,
  maxWrapperDepth: 3,       // viewOnce/ephemeral/quoted nesting
};

const tracker = new Map(); // `${jid}:${sender}` -> [{key, ts, hash}]
const MAX_SENDERS = 500;
const MAX_ENTRIES = 60;
const KEEP_MS = 60000;

function hashText(norm) {
  let h = 0;
  for (let i = 0; i < norm.length; i += 1) h = ((h << 5) - h + norm.charCodeAt(i)) | 0;
  return `${norm.length}:${h}`;
}

function hashBody(body) {
  const norm = String(body || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!norm) return { hash: '', short: false };
  // Single char/emoji repeats are hashed too, but need more repeats
  // (shortDuplicateCount) so normal laughter/reactions are safe.
  return { hash: `t:${hashText(norm)}`, short: [...norm].length < 3 };
}

// Text-bearing field names anywhere in the raw proto: body, captions,
// quoted text, button/list/interactive labels, poll name/options,
// contact names. Bounded walk so scanning itself cannot be DoSed.
const TEXT_KEY = /^(conversation|text|caption|title|body|footer|name|optionName|displayName|description|buttonText|selectedDisplayText|selectedId|vcard|pushName)$/i;
const MEDIA_KEY = /^(imageMessage|videoMessage|audioMessage|documentMessage|stickerMessage|ptvMessage)$/;

// Anticrash field checks (static payload analysis 2026-12-23): crash
// packs abuse forwardingScore, impossible locations, giant thumbnails,
// absurd payment amounts, fake mention arrays, poll/vcard/stickerPack/
// button overflow and deep viewOnce/quoted wrapper nesting.
const WRAPPER_KEY = /^(viewOnceMessage|viewOnceMessageV2|viewOnceMessageV2Extension|ephemeralMessage|quotedMessage)$/;
const MENTION_KEY = /^(mentionedJid|nonJidMentions|groupMentions)$/;
const THUMB_KEY = /^(jpegThumbnail|thumbnail|thumbnailBuffer|thumbnailEncSha256)$/i;
const AMOUNT_KEY = /(amount|price|subtotal|grandTotal|totalAmount)/i;
const POLL_KEY = /^poll(Creation|ResultSnapshot)Message/;

// Proto int64 fields can arrive as Long-like {low, high} objects.
function numericValue(value) {
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object'
    && typeof value.low === 'number' && typeof value.high === 'number') {
    return value.high * 2 ** 32 + (value.low >>> 0);
  }
  return NaN;
}

export function inspectRawMessage(raw) {
  const texts = [];
  let totalLength = 0;
  let nodes = 0;
  let malformed = '';
  let mediaHash = '';
  let mentions = 0;
  // Supporting signals: suspicious alone, clear only combined. A fake
  // quoted participant (0@ / status@broadcast) is one — Nexora itself
  // sends fake quotes and legit forwards exist, so it never triggers
  // alone; fake quote + any other anomaly does.
  let fakeQuote = false;
  let anomalies = 0;
  const seen = new Set();
  const stack = [{ value: raw, depth: 0, key: '', parentKey: '', wrap: 0 }];
  while (stack.length) {
    const { value, depth, key, parentKey, wrap } = stack.pop();
    if (value === null || value === undefined) continue;
    if (typeof value === 'string') {
      if (THUMB_KEY.test(key) && value.length > SPAM_LIMITS.maxThumbnailBytes) {
        malformed ||= 'malformed message';
      } else if (/paramsJson$/i.test(key) && value.length > SPAM_LIMITS.maxParamsJson) {
        malformed ||= 'malformed message';
      } else if (/paramsJson$/i.test(key) && value.length > 2000) anomalies += 1;
      if (key === 'vcard') {
        if (value.length > SPAM_LIMITS.maxVcard) malformed ||= 'malformed message';
        else if (value.length > 2000) anomalies += 1;
      }
      if (TEXT_KEY.test(key) && value) {
        texts.push(value);
        totalLength += value.length;
      }
      continue;
    }
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) malformed ||= 'malformed message';
      else if (key === 'forwardingScore') {
        if (value > SPAM_LIMITS.maxForwardingScore) malformed ||= 'malformed message';
        else if (value > 127) anomalies += 1;
      } else if (key === 'degreesLatitude' && Math.abs(value) > 90) malformed ||= 'malformed message';
      else if (key === 'degreesLongitude' && Math.abs(value) > 180) malformed ||= 'malformed message';
      else if (AMOUNT_KEY.test(key) || AMOUNT_KEY.test(parentKey)) {
        if (value < 0 || value > SPAM_LIMITS.maxAmount) malformed ||= 'malformed message';
        else if (value > 1e7) anomalies += 1;
      } else if (/fileLength|fileSize/i.test(key) && (value < 0 || value > 2e9)) malformed ||= 'malformed message';
      else if (/^(width|height)$/i.test(key) && (value < 0 || value > 100000)) malformed ||= 'malformed message';
      else if (/seconds|duration/i.test(key) && (value < 0 || value > 1e7)) malformed ||= 'malformed message';
      continue;
    }
    if (typeof value !== 'object') continue;
    if (seen.has(value)) { malformed ||= 'malformed message'; continue; }
    seen.add(value);
    nodes += 1;
    if (depth > SPAM_LIMITS.maxDepth || nodes > SPAM_LIMITS.maxNodes) {
      malformed ||= 'malformed message';
      break;
    }
    if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
      if (THUMB_KEY.test(key) && value.length > SPAM_LIMITS.maxThumbnailBytes) {
        malformed ||= 'malformed message';
      } else if (THUMB_KEY.test(key) && value.length > 30 * 1024) anomalies += 1;
      if (/fileSha256/i.test(key) && value.length) {
        mediaHash ||= `m:${Buffer.from(value).toString('hex')}`;
      }
      continue;
    }
    // Long-like int64 in a checked numeric field.
    const asNumber = numericValue(value);
    if (Number.isFinite(asNumber) && (key === 'forwardingScore' || AMOUNT_KEY.test(key)
      || key === 'degreesLatitude' || key === 'degreesLongitude')) {
      stack.push({ value: asNumber, depth, key, parentKey, wrap });
      continue;
    }
    if (Array.isArray(value)) {
      if (value.length > SPAM_LIMITS.maxArray) malformed ||= 'malformed message';
      if (MENTION_KEY.test(key)) {
        mentions += value.length;
        if (mentions > SPAM_LIMITS.maxMentions) malformed ||= 'malformed message';
        else if (mentions > 50) anomalies += 1;
        // Note: ">50 mentions who are not group participants" is not
        // checked — the handler has no participant list without an
        // extra groupMetadata API call per message. The 256 cap plus
        // anomaly combination covers the measured fake-mention packs.
      }
      if (/buttons$/i.test(key) && value.length > SPAM_LIMITS.maxButtons) {
        malformed ||= 'malformed message';
      }
      if (key === 'stickers' && value.length > SPAM_LIMITS.maxStickers) {
        malformed ||= 'malformed message';
      }
      if (key === 'contacts' && value.length > SPAM_LIMITS.maxContacts) {
        malformed ||= 'malformed message';
      }
      if (THUMB_KEY.test(key) && value.length > SPAM_LIMITS.maxThumbnailBytes) {
        malformed ||= 'malformed message';
      }
      for (let i = Math.min(value.length, SPAM_LIMITS.maxArray) - 1; i >= 0; i -= 1) {
        stack.push({ value: value[i], depth: depth + 1, key, parentKey: key, wrap });
      }
      continue;
    }
    const wrapDepth = WRAPPER_KEY.test(key) ? wrap + 1 : wrap;
    if (wrapDepth > SPAM_LIMITS.maxWrapperDepth) malformed ||= 'malformed message';
    if (key === 'contextInfo'
      && (value.participant === '0@s.whatsapp.net' || value.remoteJid === 'status@broadcast')
      && value.quotedMessage) {
      fakeQuote = true;
    }
    if (POLL_KEY.test(key)) {
      if (typeof value.name === 'string' && value.name.length > SPAM_LIMITS.maxPollName) {
        malformed ||= 'malformed message';
      }
      const options = value.options || value.pollVotes;
      if (Array.isArray(options)) {
        if (options.length > SPAM_LIMITS.maxPollOptions) malformed ||= 'malformed message';
        for (const opt of options.slice(0, SPAM_LIMITS.maxArray)) {
          const optText = opt?.optionName ?? opt?.name;
          if (typeof optText === 'string' && optText.length > SPAM_LIMITS.maxPollOption) {
            malformed ||= 'malformed message';
          }
        }
      }
    }
    if (key === 'stickerPackMessage' && Array.isArray(value.stickers)
      && value.stickers.length > SPAM_LIMITS.maxStickers) {
      malformed ||= 'malformed message';
    }
    if (MEDIA_KEY.test(key) && !mediaHash) {
      const sha = value.fileSha256;
      const shaHex = Buffer.isBuffer(sha) || sha instanceof Uint8Array
        ? Buffer.from(sha).toString('hex')
        : (typeof sha === 'string' ? sha : '');
      if (shaHex) mediaHash = `m:${key}:${shaHex}`;
      else if (value.url || value.directPath) {
        mediaHash = `m:${key}:${hashText(`${value.url || value.directPath}|${value.fileLength || ''}`)}`;
      }
    }
    const entries = Object.entries(value);
    if (entries.length > 500) malformed ||= 'malformed message';
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      stack.push({
        value: entries[i][1], depth: depth + 1, key: entries[i][0], parentKey: key, wrap: wrapDepth,
      });
    }
  }
  if (!malformed && fakeQuote && anomalies > 0) malformed = 'malformed message';
  return { texts, totalLength, malformed, mediaHash };
}

// Virtex / crash-payload shape check. Shape only — payload is never
// echoed back anywhere. Thresholds sit above legit long menus/messages:
// a 6k-char, 300-line decorated menu passes; crash text does not.
export function isVirtex(body) {
  const text = String(body || '');
  if (!text) return false;
  if (text.length >= SPAM_LIMITS.virtexLength) return true;
  let lines = 1;
  for (let i = 0; i < text.length; i += 1) if (text[i] === '\n') lines += 1;
  if (lines >= SPAM_LIMITS.virtexLines) return true;
  if (text.length >= 300) {
    const combining = (text.match(/\p{M}/gu) || []).length;
    if (combining > 200 && combining / text.length > 0.5) return true; // above vocalized Arabic/Hebrew
    const zeroWidth = (text.match(/[\u200b-\u200f\u2060\ufeff]/g) || []).length;
    if (zeroWidth > 100 && zeroWidth / text.length > 0.2) return true;
    const bidi = (text.match(/[\u202a-\u202e\u2066-\u2069]/g) || []).length;
    if (bidi > 50) return true;
    if (/(.)\1{999,}/su.test(text)) return true;
  }
  return false;
}

// Record one message from a sender and judge it.
// Returns { level: 'none'|'borderline'|'clear', reason, waveKeys }
export function trackSpam(jid, sender, { key, body, raw, now = Date.now() } = {}) {
  const k = `${jid}:${sender}`;
  let entries = (tracker.get(k) || []).filter((e) => now - e.ts < KEEP_MS);
  const inspected = raw ? inspectRawMessage(raw) : { texts: [], totalLength: 0, malformed: '', mediaHash: '' };
  const bodyHash = hashBody(body);
  const dupHash = inspected.mediaHash || bodyHash.hash;
  entries.push({ key, ts: now, hash: dupHash, short: !inspected.mediaHash && bodyHash.short });
  if (entries.length > MAX_ENTRIES) entries = entries.slice(-MAX_ENTRIES);
  tracker.set(k, entries);
  if (tracker.size > MAX_SENDERS) {
    for (const [key2, arr] of tracker) {
      if (!arr.length || now - arr[arr.length - 1].ts > KEEP_MS) tracker.delete(key2);
    }
  }

  const waveKeys = entries.map((e) => e.key).filter(Boolean);
  const inWindow = (ms) => entries.filter((e) => now - e.ts < ms).length;

  if (inspected.malformed) return { level: 'clear', reason: inspected.malformed, waveKeys };
  if (isVirtex(body) || inspected.totalLength >= SPAM_LIMITS.virtexTotalLength
    || inspected.texts.some((t) => isVirtex(t))) {
    return { level: 'clear', reason: 'virtex', waveKeys };
  }
  if (inWindow(SPAM_LIMITS.waveWindowMs) >= SPAM_LIMITS.waveCount) {
    return { level: 'clear', reason: 'flood', waveKeys };
  }
  if (inWindow(SPAM_LIMITS.repeatWindowMs) >= SPAM_LIMITS.repeatCount) {
    return { level: 'clear', reason: 'repeated flood waves', waveKeys };
  }
  const hash = entries[entries.length - 1].hash;
  if (hash) {
    const dupes = entries.filter(
      (e) => e.hash === hash && now - e.ts < SPAM_LIMITS.duplicateWindowMs,
    ).length;
    const needed = entries[entries.length - 1].short
      ? SPAM_LIMITS.shortDuplicateCount : SPAM_LIMITS.duplicateCount;
    if (dupes >= needed) {
      return { level: 'clear', reason: 'duplicate spam', waveKeys };
    }
  }
  if (inWindow(SPAM_LIMITS.borderlineWindowMs) >= SPAM_LIMITS.borderlineCount) {
    return { level: 'borderline', reason: 'flooding', waveKeys };
  }
  return { level: 'none', reason: '', waveKeys };
}

export function resetSpam(jid, sender) {
  tracker.delete(`${jid}:${sender}`);
}

// Clear-case enforcement: delete the whole wave from the start, report
// to WhatsApp (fork reportSpam, best-effort), then block (private) or
// kick regardless of admin status (group; WhatsApp may refuse creator).
export async function enforceSpam(sock, { jid, sender, verdict, isGroup }) {
  let deleted = 0;
  for (const key of verdict.waveKeys) {
    try {
      await sock.sendMessage(jid, { delete: key });
      deleted += 1;
    } catch (_) { /* already gone / no rights */ }
  }

  // Report fallback chain (fork r27 spam-report socket): reportSpam
  // needs a captured reporting_tag and throws without one, so fall back
  // to reportContact, then reportUser. NEVER reportGroup — it leaves
  // the group after success.
  let reported = false;
  const reportTarget = isGroup ? jid : sender;
  const attempts = [
    () => sock.reportSpam?.(reportTarget, { maxMessages: 5 }),
    () => sock.reportContact?.(sender, verdict.waveKeys),
    () => sock.reportUser?.(sender, 'spam'),
  ];
  for (const attempt of attempts) {
    if (reported) break;
    try {
      const res = await attempt();
      if (res !== undefined && res?.success !== false) reported = true;
    } catch (_) { /* try next in chain — never fake a report */ }
  }

  const num = String(sender).split('@')[0].split(':')[0];
  if (!isGroup) {
    let blocked = false;
    try {
      await sock.updateBlockStatus(sender, 'block');
      blocked = true;
    } catch (_) { /* block refused */ }
    resetSpam(jid, sender);
    return { deleted, reported, blocked, kicked: false };
  }

  let kicked = false;
  try {
    const res = await sock.groupParticipantsUpdate(jid, [sender], 'remove');
    const status = Array.isArray(res) ? String(res[0]?.status ?? '200') : '200';
    kicked = status === '200';
  } catch (_) { /* creator / bot not admin — handled below */ }
  resetSpam(jid, sender);

  const notice = kicked
    ? fill(TEXT.removed, {
      user: `@${num}`, reason: verdict.reason, count: deleted,
      reported: reported ? TEXT.reportedPart : '',
    })
    : fill(TEXT.cannotKick, { user: `@${num}` });
  await sock.sendMessage(jid, { text: notice, mentions: [sender] }).catch(() => {});
  return { deleted, reported, blocked: false, kicked };
}
