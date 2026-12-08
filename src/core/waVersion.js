/**
 * waVersion.js — the WAWeb build the sockets advertise.
 *
 * WhatsApp closes the handshake with 405 "Connection Failure" when the
 * advertised build is too old, and the library keeps handing back the 2024
 * build 2.3000.1044479778. On 8 Dec 2026 that took the bot offline for five
 * hours: every connect died in about a second, and the extra sessions looped
 * the same way.
 *
 * Preference order: WA_VERSION env → live baileys-version.json → the
 * library's answer if it clears the floor → the floor. Never return
 * undefined: that silently falls back to the same stale default.
 */

const WA_VERSION_FLOOR = [2, 3000, 1057913156]; // web.whatsapp.com/sw.js client_revision, Dec 2026
const VERSION_URL = 'https://raw.githubusercontent.com/WhiskeySockets/Baileys/master/src/Defaults/baileys-version.json';
const SW_URL = 'https://web.whatsapp.com/sw.js';
const SW_HEADERS = {
  'sec-fetch-site': 'none',
  'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

const cmpVersion = (a, b) => {
  for (let i = 0; i < 3; i += 1) {
    const x = Number(a?.[i] ?? 0);
    const y = Number(b?.[i] ?? 0);
    if (x !== y) return x - y;
  }
  return 0;
};

const parseVersion = (raw) => {
  const v = String(raw || '').trim().split('.').map((n) => Number(n));
  return v.length === 3 && v.every((n) => Number.isFinite(n)) ? v : null;
};

export async function resolveWaVersion({ fetchLatest } = {}) {
  const fromEnv = parseVersion(process.env.WA_VERSION);
  if (fromEnv) return { version: fromEnv, source: 'WA_VERSION' };

  // The revision the real web client runs. Freshest signal there is, and the
  // same one the baileys fork now reads.
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(SW_URL, { signal: controller.signal, headers: SW_HEADERS });
    clearTimeout(timer);
    const text = await res.text();
    const m = text.match(/\\?"client_revision\\?":\s*(\d+)/);
    const swVersion = m ? [2, 3000, Number(m[1])] : null;
    if (swVersion && cmpVersion(swVersion, WA_VERSION_FLOOR) >= 0) {
      return { version: swVersion, source: 'sw.js' };
    }
  } catch {
    // fall through
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(VERSION_URL, { signal: controller.signal });
    clearTimeout(timer);
    const live = parseVersion((await res.json())?.version?.join('.'));
    if (live && cmpVersion(live, WA_VERSION_FLOOR) >= 0) return { version: live, source: 'live' };
  } catch {
    // fall through
  }

  try {
    const { version: libVersion } = await fetchLatest();
    if (Array.isArray(libVersion) && cmpVersion(libVersion, WA_VERSION_FLOOR) >= 0) {
      return { version: libVersion, source: 'library' };
    }
    if (Array.isArray(libVersion)) {
      return { version: WA_VERSION_FLOOR, source: `floor (library offered stale ${libVersion.join('.')})` };
    }
  } catch {
    // fall through
  }

  return { version: WA_VERSION_FLOOR, source: 'floor' };
}

export { WA_VERSION_FLOOR, cmpVersion, parseVersion };
