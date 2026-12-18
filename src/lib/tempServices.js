// Disposable temp-mail (temp-mail.io) and public temp SMS numbers (Omegatech).
// Addresses/numbers are throwaway and shared: any OTP is visible to everyone.

// --- Temp mail ---
const TEMPMAIL_API = 'https://api.internal.temp-mail.io/api/v3';

function randomCorsHeader(length = 15) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function tempmailHeaders() {
  return {
    'Content-Type': 'application/json',
    'Application-Name': 'web',
    'Application-Version': '4.0.0',
    'X-CORS-Header': randomCorsHeader(),
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    Referer: 'https://temp-mail.io/',
  };
}

export async function createTempMail() {
  try {
    const res = await fetch(`${TEMPMAIL_API}/email/new`, {
      method: 'POST',
      headers: tempmailHeaders(),
      body: JSON.stringify({ min_name_length: 10, max_name_length: 12 }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`temp-mail.io returned HTTP ${res.status}.`);
    const data = await res.json();
    if (!data?.email) throw new Error('temp-mail.io returned no address.');
    return { ok: true, email: data.email, token: data.token ?? null };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function getInbox(email) {
  try {
    // NOTE: the email goes in the path RAW — encodeURIComponent turns '@' into
    // '%40', which temp-mail.io rejects with HTTP 400. '@' and '.' are path-safe.
    const res = await fetch(`${TEMPMAIL_API}/email/${email}/messages`, {
      headers: tempmailHeaders(),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`temp-mail.io returned HTTP ${res.status}.`);
    const messages = await res.json();
    return { ok: true, messages: Array.isArray(messages) ? messages : [] };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export function formatMailTime(created_at) {
  if (!created_at) return 'unknown time';
  return String(created_at).slice(0, 16).replace('T', ' ');
}

// --- Temp numbers (list cached 10 min; only `limit` works server-side) ---
const TEMPNUMBER_BASE = 'https://api.omegatech.app/api/tools/Temp-number';
const NUMBERS_TTL_MS = 10 * 60 * 1000;

let numbersCache = { at: 0, list: [] };

async function tempnumberGetJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`omegatech HTTP ${res.status}`);
  const data = await res.json();
  if (data.success !== true || !data.data) throw new Error(data.error || 'omegatech refused');
  return data.data;
}

export async function getNumbers() {
  if (Date.now() - numbersCache.at < NUMBERS_TTL_MS && numbersCache.list.length) {
    return numbersCache.list;
  }
  const data = await tempnumberGetJson(`${TEMPNUMBER_BASE}?action=numbers`);
  numbersCache = { at: Date.now(), list: data.numbers || [] };
  return numbersCache.list;
}

export async function getOtps({ limit = 100 } = {}) {
  const data = await tempnumberGetJson(`${TEMPNUMBER_BASE}?action=otps&limit=${Math.min(limit, 100)}`);
  return data.otps || [];
}

export function filterOtps(otps, term) {
  if (!term) return otps;
  const t = term.toLowerCase();
  return otps.filter((o) =>
    [o.country, o.sender, o.number, o.maskedNumber, o.message, o.otp]
      .some((v) => String(v || '').toLowerCase().includes(t))
  );
}

export async function getCountries() {
  const list = await getNumbers();
  const counts = new Map();
  for (const n of list) {
    counts.set(n.country, (counts.get(n.country) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([country, count]) => ({ country, count, flag: list.find((n) => n.country === country)?.flag || '' }))
    .sort((a, b) => b.count - a.count);
}
