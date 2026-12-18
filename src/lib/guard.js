// Group guards and WhatsApp number checks: anti-feature enforcement,
// bot detection, and the two ban-check probes.
import { db } from '../database/db.js';
import { mixedCard } from './interactiveKit.js';
import { downloadMediaMessage, getContentType, initAuthCreds, generateRegistrationId } from 'baileys';
import { fill } from '../../config/strings.js';
import * as crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import libsignal from 'libsignal';
import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { parsePhoneNumber } from 'libphonenumber-js';

// ── antiGuard ──
// Shared 3-strike enforcement; strikes live per-group on the group record.

// Edit text here
const TEXT = {
  strike: '🚫 {user} {reason}\n⚠️ *Strike {count}/{max}*',
  removed: ' — removed from the group.',
  footer: 'Protection: {max} strikes = removal',
  strikesButton: '📜 Strikes',
  forgiveButton: '🕊️ Forgive',
  kickButton: '👟 Kick now',
  cannotRemove: '⚠️ Cannot remove @{number}. The bot is not a group admin, so warnings stay.',
};

const MAX_STRIKES = 3;

export async function strikeAndKick(sock, { jid, sender, key, reason, extra }) {
  const num = String(sender).split('@')[0].split(':')[0];
  try {
    await sock.sendMessage(jid, { delete: key });
  } catch (_) { /* message already gone or bot lacks rights */ }

  const groupData = db.getGroup(jid);
  const warns = { ...(groupData.warnings || {}) };
  const count = (warns[sender] ?? 0) + 1;
  warns[sender] = count;
  db.setGroup(jid, { warnings: warns });

  const strikeLine = (user) => fill(TEXT.strike, { user, reason, count, max: MAX_STRIKES })
    + (count >= MAX_STRIKES ? TEXT.removed : '')
    + (extra ? `\n\n${extra}` : '');
  const strikeText = strikeLine(`+${num}`);
  try {
    await mixedCard(sock, jid, { text: strikeText, footer: fill(TEXT.footer, { max: MAX_STRIKES }) }, [
      { kind: 'action', label: TEXT.strikesButton, cmd: `.warns @${num}` },
      { kind: 'action', label: TEXT.forgiveButton, cmd: `.warns reset @${num}` },
      { kind: 'action', label: TEXT.kickButton, cmd: `.kick @${num}` },
    ]);
  } catch (_) {
    await sock.sendMessage(jid, {
      text: strikeLine(`@${num}`),
      mentions: [sender],
    }).catch(() => {});
  }

  if (count >= MAX_STRIKES) {
    try {
      await sock.groupParticipantsUpdate(jid, [sender], 'remove');
      warns[sender] = 0;
      db.setGroup(jid, { warnings: warns });
    } catch (_) {
      await sock.sendMessage(jid, {
        text: fill(TEXT.cannotRemove, { number: num }),
        mentions: [sender],
      }).catch(() => {});
    }
  }
  return count;
}

export async function isExempt(m) {
  if (m.fromMe || await m.isOwner) return true;
  try {
    return await m.isAdmin();
  } catch (_) {
    return false;
  }
}

const SPAM_MAX = 5;
const SPAM_WINDOW = 8000;
const floodTracker = new Map(); // `${jid}:${sender}` -> [timestamps]

export function isFlooding(jid, sender, now = Date.now()) {
  const k = `${jid}:${sender}`;
  const stamps = (floodTracker.get(k) || []).filter((t) => now - t < SPAM_WINDOW);
  stamps.push(now);
  floodTracker.set(k, stamps);
  if (floodTracker.size > 500) {
    for (const [key, arr] of floodTracker) {
      if (!arr.length || now - arr[arr.length - 1] > 600000) floodTracker.delete(key);
    }
  }
  return stamps.length > SPAM_MAX;
}

export function resetFlood(jid, sender) {
  floodTracker.delete(`${jid}:${sender}`);
}

const snitchCache = new Map(); // jid -> [{ id, ts, sender, body, type, message }]
const SNITCH_CAP = 100;
const MAX_SNITCH_GROUPS = 100; // total groups tracked — unbounded otherwise

export function snitchRemember(jid, { id, sender, body, type, message }) {
  if (!snitchCache.has(jid) && snitchCache.size >= MAX_SNITCH_GROUPS) {
    snitchCache.delete(snitchCache.keys().next().value);
  }
  const ring = snitchCache.get(jid) || [];
  ring.push({ id, ts: Date.now(), sender, body, type, message });
  while (ring.length > SNITCH_CAP) ring.shift();
  snitchCache.set(jid, ring);
}

export function snitchRecall(jid, keyId) {
  const ring = snitchCache.get(jid) || [];
  return ring.find((e) => e.id === keyId) || null;
}

function findMediaContent(message) {
  let content = message?.message || {};
  let type = getContentType(content);
  for (let depth = 0; depth < 4 && type; depth += 1) {
    if (['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage'].includes(type)) {
      return { type, content: content[type] };
    }
    const wrapped = content[type];
    if (!wrapped?.message || !['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'documentWithCaptionMessage'].includes(type)) break;
    content = wrapped.message;
    type = getContentType(content);
  }
  return { type, content: type ? content[type] : null };
}

export async function repostDeletedEntry(sock, jid, entry) {
  const num = String(entry.sender).split('@')[0].split(':')[0];
  const mentions = [entry.sender];
  const label = `🗑️ *Anti-delete* — @${num} deleted`;
  const raw = entry.message?.message ? entry.message : null;
  if (!raw) return false;
  const media = findMediaContent(raw);
  if (!['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage'].includes(media.type)) return false;
  const buffer = await downloadMediaMessage(raw, 'buffer', {});
  if (!buffer?.length) throw new Error('empty media buffer');
  const payload = { mentions };
  if (media.type === 'imageMessage') {
    payload.image = buffer;
    payload.caption = `${label}:\n\n${media.content?.caption || entry.body || 'image'}`;
    payload.mimetype = media.content?.mimetype || 'image/jpeg';
  } else if (media.type === 'videoMessage') {
    payload.video = buffer;
    payload.caption = `${label}:\n\n${media.content?.caption || entry.body || 'video'}`;
    payload.mimetype = media.content?.mimetype || 'video/mp4';
    payload.gifPlayback = !!media.content?.gifPlayback;
  } else if (media.type === 'audioMessage') {
    payload.audio = buffer;
    payload.mimetype = media.content?.mimetype || 'audio/ogg; codecs=opus';
    payload.ptt = !!media.content?.ptt;
  } else if (media.type === 'stickerMessage') {
    payload.sticker = buffer;
  } else {
    payload.document = buffer;
    payload.fileName = media.content?.fileName || 'deleted-file';
    payload.mimetype = media.content?.mimetype || 'application/octet-stream';
    payload.caption = `${label}:\n\n${media.content?.caption || entry.body || 'document'}`;
  }
  await sock.sendMessage(jid, payload);
  if (media.type === 'stickerMessage') await sock.sendMessage(jid, { text: `${label}: sticker`, mentions });
  return true;
}

// ── bancheck ──
// Layered ban check: session lookup, tokenless exist probe, local history.
// Keep TOKENLESS_UA current; an old_version answer means it needs a bump.

const curve = libsignal.curve;

const HISTORY_PATH = process.env.BANCHECK_HISTORY_PATH
  || path.resolve(process.cwd(), 'database/bancheck-history.jsonl');

export function recordSighting(number, state, source = 'check') {
  try {
    const dir = path.dirname(HISTORY_PATH);
    fs.mkdirSync(dir, { recursive: true });
    const clean = String(number).replace(/\D/g, '');
    const line = JSON.stringify({ number: clean, state, at: Date.now(), source });
    fs.appendFileSync(HISTORY_PATH, line + '\n', 'utf-8');
  } catch (err) {
    console.warn('[bancheck] history write failed:', err?.message || err);
  }
}

function readHistory() {
  try {
    return fs.readFileSync(HISTORY_PATH, 'utf-8')
      .split('\n')
      .filter(Boolean)
      .map((l) => { try { return JSON.parse(l); } catch { return null; } })
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function wasActiveBefore(number) {
  const clean = String(number).replace(/\D/g, '');
  const events = readHistory();
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const e = events[i];
    if (e.number === clean && e.state === 'active') return e;
  }
  return null;
}

export const TOKENLESS_UA = 'WhatsApp/2.27.5.12 iOS/18.0.1 Device/Apple-iPhone_15';

const BAN_REASONS = new Set(['blocked', 'banned', 'deactivated']);

const CC_ONE_DIGIT = new Set(['1', '7']);
const CC_THREE_DIGIT = new Set([
  '212', '213', '216', '218', '220', '221', '222', '223', '224', '225', '226', '227', '228', '229',
  '230', '231', '232', '233', '234', '235', '236', '237', '238', '239', '240', '241', '242', '243',
  '244', '245', '246', '247', '248', '249', '250', '251', '252', '253', '254', '255', '256', '257',
  '258', '260', '261', '262', '263', '264', '265', '266', '267', '268', '269', '290', '291', '297',
  '298', '299', '350', '351', '352', '353', '354', '355', '356', '357', '358', '359', '370', '371',
  '372', '373', '374', '375', '376', '377', '378', '379', '380', '381', '382', '383', '385', '386',
  '387', '389', '420', '421', '423', '500', '501', '502', '503', '504', '505', '506', '507', '508',
  '509', '590', '591', '592', '593', '594', '595', '596', '597', '598', '599', '670', '672', '673',
  '674', '675', '676', '677', '678', '679', '680', '681', '682', '683', '684', '685', '686', '687',
  '688', '689', '690', '691', '692', '850', '852', '853', '855', '856', '870', '880', '886', '960',
  '961', '962', '963', '964', '965', '966', '967', '968', '970', '971', '972', '973', '974', '975',
  '976', '977', '992', '993', '994', '995', '996', '998',
]);

function splitCc(number) {
  if (CC_ONE_DIGIT.has(number.slice(0, 1))) return [number.slice(0, 1), number.slice(1)];
  if (CC_THREE_DIGIT.has(number.slice(0, 3))) return [number.slice(0, 3), number.slice(3)];
  return [number.slice(0, 2), number.slice(2)];
}

const b64url = (b) => Buffer.from(b).toString('base64url');
const toUrlHex = (b) => [...b].map((x) => '%' + x.toString(16).padStart(2, '0')).join('');

const lastProbe = { t: 0 };
const MIN_SPACING_MS = 3000;

export function normalizeExistResponse(raw) {
  const reason = raw?.reason ?? null;
  if (raw?.status === 'ok') return { verdict: 'registered', reason, raw };
  if (raw?.type === 'existing') return { verdict: 'registered', reason, raw };
  if (raw?.wa_old_device_name || raw?.wa_old_eligible === 1) {
    return { verdict: 'registered', reason, raw };
  }
  if (reason && BAN_REASONS.has(reason)) return { verdict: 'banned', reason, raw };
  if (reason === 'incorrect') return { verdict: 'not_on_whatsapp', reason, raw };
  if (reason === 'temporarily_unavailable') return { verdict: 'throttled', reason, raw };
  if (reason === 'old_version') return { verdict: 'old_version', reason, raw };
  if (reason === 'bad_param') return { verdict: 'bad_param', reason, raw };
  return { verdict: 'unknown', reason, raw };
}

export async function probeExistTokenless(number, ua = TOKENLESS_UA) {
  const clean = String(number).replace(/\D/g, '');
  if (clean.length < 7) throw new Error('number too short');
  const [cc, inNumber] = splitCc(clean);

  const identity = curve.generateKeyPair();
  const noise = curve.generateKeyPair();
  const preKey = curve.generateKeyPair();
  const regId = crypto.randomInt(1, 0x3fff);
  const skeyId = crypto.randomInt(1, 0xffff);

  const regIdBuf = Buffer.alloc(4);
  regIdBuf.writeInt32BE(regId);
  const skeyIdBuf = Buffer.concat([Buffer.alloc(1), Buffer.from([(skeyId >>> 8) & 0xff, skeyId & 0xff])]);
  const preKeyPub = preKey.pubKey.length === 33 ? preKey.pubKey : Buffer.concat([Buffer.from([5]), preKey.pubKey]);

  const params = [
    ['cc', cc],
    ['in', inNumber],
    ['lg', 'en'],
    ['lc', 'GB'],
    ['authkey', b64url(noise.pubKey)],
    ['e_regid', b64url(regIdBuf)],
    ['e_keytype', 'BQ'],
    ['e_ident', b64url(identity.pubKey)],
    ['e_skey_id', b64url(skeyIdBuf)],
    ['e_skey_val', b64url(preKey.pubKey)],
    ['e_skey_sig', b64url(curve.calculateSignature(identity.privKey, preKeyPub))],
    ['id', toUrlHex(crypto.randomBytes(20))],
  ];
  const query = params.map(([k, v]) => `${k}=${v}`).join('&');

  const wait = lastProbe.t + MIN_SPACING_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastProbe.t = Date.now();

  const res = await fetch('https://v.whatsapp.net/v2/exist?' + query, {
    headers: { 'User-Agent': ua, 'Accept': 'text/json' },
  });
  const raw = await res.json();
  return normalizeExistResponse(raw);
}

export const BAN_STATUS_TEXT = {
  not_banned: 'Not banned — on WhatsApp',
  banned: 'BANNED (confirmed by WhatsApp)',
  likely_banned: 'Likely banned/deleted — was on WhatsApp before, gone now',
  never_registered: 'Never on WhatsApp',
  unknown: 'Could not determine',
};

export async function checkNumber(sock, number, opts = {}) {
  const clean = String(number).replace(/\D/g, '');
  const useSession = opts.session !== false && typeof sock?.onWhatsApp === 'function';
  const useProbe = opts.probe !== false; // tokenless probe, no constants needed

  let registered = null;
  if (useSession) {
    try {
      const [info] = await sock.onWhatsApp(clean);
      registered = Boolean(info?.exists);
    } catch {
      registered = null;
    }
  }

  let probe = null;
  if (useProbe) {
    try {
      probe = await probeExistTokenless(clean, opts.ua);
    } catch {
      probe = null;
    }
  }

  if (probe?.verdict === 'registered') {
    registered = true;
    recordSighting(clean, 'active', 'probe');
    return { number: clean, registered: true, ban: 'not_banned', evidence: { probe } };
  }
  if (probe?.verdict === 'banned') {
    recordSighting(clean, 'gone', 'probe');
    return { number: clean, registered: false, ban: 'banned', evidence: { probe } };
  }
  if (registered === true) {
    recordSighting(clean, 'active', 'session');
    return { number: clean, registered: true, ban: 'not_banned', evidence: { probe } };
  }

  const wasActive = wasActiveBefore(clean);
  recordSighting(clean, 'gone', probe ? 'probe' : 'session');

  const ban = wasActive ? 'likely_banned' : 'never_registered';
  if (probe?.verdict === 'throttled' || probe?.verdict === 'old_version' || probe?.verdict === 'bad_param') {
    if (registered === null && !wasActive) {
      return { number: clean, registered, ban: 'unknown', evidence: { probe } };
    }
  }
  return { number: clean, registered: registered ?? false, ban, evidence: { probe, wasActive } };
}

// ── waBanCheck ──
// Registration-endpoint probe with fresh creds. Probing a clean number
// makes WhatsApp attempt an SMS OTP to it.

const WA_VERSION = '2.26.36.74';
const MOBILE_REGISTRATION_ENDPOINT = 'https://v.whatsapp.net/v2';
const PROBE_TIMEOUT_MS = 15000;
const IOS_UA_VERSION = '18.2';

function urlencode(str) {
  return String(str).replace(/-/g, '%2d').replace(/_/g, '%5f').replace(/~/g, '%7e');
}

function freshCreds() {
  const creds = initAuthCreds();
  return {
    ...creds,
    deviceId: Buffer.from(uuidv4().replace(/-/g, ''), 'hex').toString('base64url'),
    phoneId: uuidv4(),
    identityId: crypto.randomBytes(20),
    backupToken: crypto.randomBytes(20),
  };
}

const WA_VERSION_HASH = crypto.createHash('md5').update(WA_VERSION).digest('hex');
const MOBILE_TOKEN = Buffer.from('0a1mLfGUIBVrMKF1RdvLI5lkRBvof6vn0fD2QRSM' + WA_VERSION_HASH);

function registrationParams(params) {
  const e_regid = Buffer.alloc(4);
  e_regid.writeInt32BE(params.registrationId ?? generateRegistrationId());
  const countryCode = params.phoneNumberCountryCode.replace('+', '').trim();
  const nationalNumber = params.phoneNumberNationalNumber.replace(/[/-\s)(]/g, '').trim();
  const bufHexUrl = (buffer) =>
    Buffer.from(buffer).toString('hex').match(/.{1,2}/g).map((b) => `%${b.toLowerCase()}`).join('');

  return {
    cc: countryCode,
    in: nationalNumber,
    Rc: '0',
    lg: 'en',
    lc: 'GB',
    mistyped: '6',
    authkey: Buffer.from(params.noiseKey.public).toString('base64url'),
    e_regid: e_regid.toString('base64url'),
    e_keytype: 'BQ',
    e_ident: Buffer.from(params.signedIdentityKey.public).toString('base64url'),
    e_skey_id: 'AAAA',
    e_skey_val: Buffer.from(params.signedPreKey.keyPair.public).toString('base64url'),
    e_skey_sig: Buffer.from(params.signedPreKey.signature).toString('base64url'),
    fdid: params.phoneId,
    network_ratio_type: '1',
    expid: params.deviceId,
    simnum: '1',
    hasinrc: '1',
    pid: Math.floor(Math.random() * 1000).toString(),
    id: bufHexUrl(params.identityId),
    backup_token: bufHexUrl(params.backupToken),
    token: crypto.createHash('md5').update(Buffer.concat([MOBILE_TOKEN, Buffer.from(nationalNumber)])).digest('hex'),
    fraud_checkpoint_code: undefined,
  };
}

async function probeCode(params) {
  const query = {
    ...registrationParams(params),
    mcc: `${params.phoneNumberMobileCountryCode}`.padStart(3, '0'),
    mnc: `${params.phoneNumberMobileNetworkCode || '001'}`.padStart(3, '0'),
    sim_mcc: '000',
    sim_mnc: '000',
    method: params.method || 'sms',
    reason: '',
    hasav: '1',
  };
  const qs = Object.entries(query)
    .filter(([, v]) => v !== null && v !== undefined)
    .map(([k, v]) => `${k}=${urlencode(v)}`)
    .join('&');

  const response = await axios.get(`${MOBILE_REGISTRATION_ENDPOINT}/code?${qs}`, {
    headers: { 'User-Agent': `WhatsApp/${WA_VERSION} iOS/${IOS_UA_VERSION} Device/Apple-iPhone_13` },
    timeout: PROBE_TIMEOUT_MS,
    validateStatus: () => true, // WA returns 4xx with a JSON body for bans — read it
  });
  const data = typeof response.data === 'object' ? response.data : {};
  if (process.env.NEXORA_BANCHECK_DEBUG) {
    console.log('[waBanCheck] probe HTTP', response.status, '| qs:', qs.slice(0, 200), '| body:', JSON.stringify(data).slice(0, 300));
  }
  return data;
}

export async function checkWhatsApp(jid) {
  if (!jid || typeof jid !== 'string') throw new Error('enter jid');

  let phoneNumber = jid.includes('@') ? jid.split('@')[0] : jid;
  phoneNumber = phoneNumber.replace(/[^\d+]/g, '');
  if (phoneNumber.startsWith('0')) phoneNumber = phoneNumber.substring(1);
  if (phoneNumber.startsWith('+')) phoneNumber = phoneNumber.substring(1);
  if (phoneNumber.length < 6) throw new Error('could not parse a valid phone number');

  const parsed = parsePhoneNumber(`+${phoneNumber}`);
  if (!parsed || !parsed.countryCallingCode || !parsed.nationalNumber) {
    throw new Error('could not parse a valid phone number (include the country code)');
  }

  const creds = freshCreds();
  const json = await probeCode({
    ...creds,
    phoneNumber: `+${phoneNumber}`,
    phoneNumberCountryCode: `+${parsed.countryCallingCode}`,
    phoneNumberNationalNumber: parsed.nationalNumber,
    phoneNumberMobileCountryCode: '510',   // verbatim from the reference probe
    phoneNumberMobileNetworkCode: '10',
    method: 'sms',
  });

  const result = {
    number: `+${phoneNumber}`,
    isBanned: false,
    isNeedOfficialWa: false,
    data: null,
    status: 'unknown',
  };

  if (json.appeal_token) {
    result.isBanned = true;
    result.status = 'banned';
    result.data = {
      violation_type: json.violation_type || null,
      in_app_ban_appeal: json.in_app_ban_appeal ?? null,
      appeal_token: json.appeal_token || null,
    };
  } else if (json.custom_block_screen || json.reason === 'blocked') {
    result.isNeedOfficialWa = true;
    result.status = 'restricted';
  } else if (json.reason === 'temporarily_unavailable') {
    result.status = 'unavailable';
    result.retryAfter = json.retry_after || 3600;
  } else if (json.status && ['ok', 'sent'].includes(json.status)) {
    result.status = 'clean';
  } else if (json.reason) {
    result.status = 'unknown';
    result.reason = json.reason;
  }

  return result;
}

// ── botDetector ──
// Bot signals: identity (name patterns) and scored behaviour.
// Exemptions are applied by the caller.

const BOT_NAME_RE =
  /(?:^|[\s\-_.@])(?:bot|wa[\s_-]?bot|whatsapp[\s_-]?bot|whats[\s_-]?app[\s_-]?bot)(?:[\s\-_.@0-9]|$)/i;
const BOT_MD_RE = /[-_]\s*x?md(?:[\s\-_0-9]|$)/i; // "-MD" / "-XMD" / "_md"-style bot suffixes

const BOX_CHARS = /[╭╮╰╯━║≡「」]/g;
const FOREIGN_PREFIX_RE = /^[!/$*#]\s*([a-z0-9]+)/i;

export function isBotName(name) {
  if (!name) return false;
  const n = String(name).toLowerCase();
  return BOT_NAME_RE.test(n) || BOT_MD_RE.test(n);
}

export function scoreBotMessage({ pushName, body, knownCommands }) {
  const reasons = [];
  let score = 0;

  if (isBotName(pushName)) {
    score += 4;
    reasons.push(`name "${pushName}" matches bot patterns`);
  }

  const text = body || '';
  if (text) {
    const boxHits = (text.match(BOX_CHARS) || []).length;
    if (boxHits >= 6) {
      score += 2;
      reasons.push(`decorated bot menu (${boxHits} box chars)`);
    }

    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const cmdLines = lines.filter((l) => /^[.!$#*/]/.test(l)).length;
    if (cmdLines >= 4 && /(menu|command|prefix|cmd)/i.test(text)) {
      score += 2;
      reasons.push(`command list (${cmdLines} command lines)`);
    }
  }

  return { score, reasons };
}

const CMD_STREAK = new Map(); // `${jid}:${sender}` -> [timestamps]
const STREAK_WINDOW = 300000; // 5 minutes
const STREAK_THRESHOLD = 3;

export function trackForeignCommand(jid, sender, body, knownCommands) {
  const m = body?.match(FOREIGN_PREFIX_RE);
  if (!m) return false;
  const cmd = m[1].toLowerCase();
  if (knownCommands.has(cmd)) return false; // ours — human talking to us

  const k = `${jid}:${sender}`;
  const now = Date.now();
  const stamps = (CMD_STREAK.get(k) || []).filter((t) => now - t < STREAK_WINDOW);
  stamps.push(now);
  CMD_STREAK.set(k, stamps);

  if (CMD_STREAK.size > 500) {
    for (const [key, arr] of CMD_STREAK) {
      if (!arr.length || now - arr[arr.length - 1] > STREAK_WINDOW * 2) CMD_STREAK.delete(key);
    }
  }
  return stamps.length >= STREAK_THRESHOLD;
}

export function resetBotTracker(jid, sender) {
  CMD_STREAK.delete(`${jid}:${sender}`);
}
