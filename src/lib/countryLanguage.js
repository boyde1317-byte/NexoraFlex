/**
 * @file src/lib/countryLanguage.js
 * Phone number → country → default language.
 *
 * Why: the bot answers in one language per chat, but its users are not one
 * country. A +62 number should open in Indonesian, a +233 number in English, a
 * +55 number in Portuguese — without anybody typing `.language` first. The
 * number is the only thing WhatsApp gives us for free on the first message, so
 * it is what the default is derived from.
 *
 * Design rules, in order of importance:
 *  1. A number never overrides a choice. Explicit settings win everywhere; this
 *     only supplies the default for a chat that has never chosen.
 *  2. Only four languages exist (en, id, es, pt). Every country outside those
 *     maps to English rather than to a language the bot cannot speak, so a
 *     wrong or missing entry costs an English reply, never a broken one.
 *  3. Unknown is honest. A number with no matching calling code returns
 *     `country: null`, and callers fall back to the bot-wide default instead of
 *     guessing a country from nothing.
 *
 * Calling-code data is the ITU list for the ranges this bot actually sees, plus
 * the NANP sub-codes that are not English-first (DO, PR, JM). It is a static
 * table on purpose: no network call, no dependency, no per-message cost.
 */

/** ISO-3166 alpha-2 → language for the three non-English languages we ship. */
const SPANISH = new Set([
  'ES', 'MX', 'AR', 'CO', 'PE', 'CL', 'VE', 'EC', 'BO', 'PY', 'UY',
  'GT', 'HN', 'SV', 'NI', 'CR', 'PA', 'DO', 'PR', 'CU', 'GQ',
]);
const PORTUGUESE = new Set(['PT', 'BR', 'AO', 'MZ', 'CV', 'GW', 'ST', 'TL']);
const INDONESIAN = new Set(['ID']);

/**
 * Calling code → ISO-3166 alpha-2. Longest prefix wins, so the NANP sub-codes
 * (1809, 1787 …) are matched before the bare `1`.
 */
export const CALLING_CODES = {
  1: 'US',
  7: 'RU',
  20: 'EG',
  27: 'ZA',
  30: 'GR',
  31: 'NL',
  32: 'BE',
  33: 'FR',
  34: 'ES',
  36: 'HU',
  39: 'IT',
  40: 'RO',
  41: 'CH',
  43: 'AT',
  44: 'GB',
  45: 'DK',
  46: 'SE',
  47: 'NO',
  48: 'PL',
  49: 'DE',
  51: 'PE',
  52: 'MX',
  53: 'CU',
  54: 'AR',
  55: 'BR',
  56: 'CL',
  57: 'CO',
  58: 'VE',
  60: 'MY',
  61: 'AU',
  62: 'ID',
  63: 'PH',
  64: 'NZ',
  65: 'SG',
  66: 'TH',
  81: 'JP',
  82: 'KR',
  84: 'VN',
  86: 'CN',
  90: 'TR',
  91: 'IN',
  92: 'PK',
  93: 'AF',
  94: 'LK',
  95: 'MM',
  98: 'IR',
  211: 'SS',
  212: 'MA',
  213: 'DZ',
  216: 'TN',
  218: 'LY',
  220: 'GM',
  221: 'SN',
  222: 'MR',
  223: 'ML',
  224: 'GN',
  225: 'CI',
  226: 'BF',
  227: 'NE',
  228: 'TG',
  229: 'BJ',
  230: 'MU',
  231: 'LR',
  232: 'SL',
  233: 'GH',
  234: 'NG',
  235: 'TD',
  236: 'CF',
  237: 'CM',
  238: 'CV',
  239: 'ST',
  240: 'GQ',
  241: 'GA',
  242: 'CG',
  243: 'CD',
  244: 'AO',
  245: 'GW',
  246: 'IO',
  248: 'SC',
  249: 'SD',
  250: 'RW',
  251: 'ET',
  252: 'SO',
  253: 'DJ',
  254: 'KE',
  255: 'TZ',
  256: 'UG',
  257: 'BI',
  258: 'MZ',
  260: 'ZM',
  261: 'MG',
  262: 'RE',
  263: 'ZW',
  264: 'NA',
  265: 'MW',
  266: 'LS',
  267: 'BW',
  268: 'SZ',
  269: 'KM',
  290: 'SH',
  291: 'ER',
  297: 'AW',
  298: 'FO',
  299: 'GL',
  350: 'GI',
  351: 'PT',
  352: 'LU',
  353: 'IE',
  354: 'IS',
  355: 'AL',
  356: 'MT',
  357: 'CY',
  358: 'FI',
  359: 'BG',
  370: 'LT',
  371: 'LV',
  372: 'EE',
  373: 'MD',
  374: 'AM',
  375: 'BY',
  376: 'AD',
  377: 'MC',
  378: 'SM',
  380: 'UA',
  381: 'RS',
  382: 'ME',
  383: 'XK',
  385: 'HR',
  386: 'SI',
  387: 'BA',
  389: 'MK',
  420: 'CZ',
  421: 'SK',
  423: 'LI',
  501: 'BZ',
  502: 'GT',
  503: 'SV',
  504: 'HN',
  505: 'NI',
  506: 'CR',
  507: 'PA',
  509: 'HT',
  591: 'BO',
  592: 'GY',
  593: 'EC',
  595: 'PY',
  597: 'SR',
  598: 'UY',
  670: 'TL',
  673: 'BN',
  675: 'PG',
  676: 'TO',
  677: 'SB',
  678: 'VU',
  679: 'FJ',
  680: 'PW',
  685: 'WS',
  686: 'KI',
  687: 'NC',
  688: 'TV',
  689: 'PF',
  691: 'FM',
  692: 'MH',
  850: 'KP',
  852: 'HK',
  853: 'MO',
  855: 'KH',
  856: 'LA',
  880: 'BD',
  886: 'TW',
  960: 'MV',
  961: 'LB',
  962: 'JO',
  963: 'SY',
  964: 'IQ',
  965: 'KW',
  966: 'SA',
  967: 'YE',
  968: 'OM',
  970: 'PS',
  971: 'AE',
  972: 'IL',
  973: 'BH',
  974: 'QA',
  975: 'BT',
  976: 'MN',
  977: 'NP',
  992: 'TJ',
  993: 'TM',
  994: 'AZ',
  995: 'GE',
  996: 'KG',
  998: 'UZ',
  // NANP sub-codes worth splitting out: Spanish-first or non-US.
  1809: 'DO',
  1829: 'DO',
  1849: 'DO',
  1787: 'PR',
  1939: 'PR',
  1876: 'JM',
};

/** Display names for the countries this bot actually meets. */
const COUNTRY_LABELS = {
  ID: ['Indonesia', '🇮🇩'],
  GH: ['Ghana', '🇬🇭'],
  NG: ['Nigeria', '🇳🇬'],
  KE: ['Kenya', '🇰🇪'],
  ZA: ['South Africa', '🇿🇦'],
  UG: ['Uganda', '🇺🇬'],
  TZ: ['Tanzania', '🇹🇿'],
  CI: ["Côte d'Ivoire", '🇨🇮'],
  CM: ['Cameroon', '🇨🇲'],
  SN: ['Senegal', '🇸🇳'],
  ET: ['Ethiopia', '🇪🇹'],
  EG: ['Egypt', '🇪🇬'],
  MA: ['Morocco', '🇲🇦'],
  BR: ['Brazil', '🇧🇷'],
  PT: ['Portugal', '🇵🇹'],
  AO: ['Angola', '🇦🇴'],
  MZ: ['Mozambique', '🇲🇿'],
  MX: ['Mexico', '🇲🇽'],
  AR: ['Argentina', '🇦🇷'],
  CO: ['Colombia', '🇨🇴'],
  PE: ['Peru', '🇵🇪'],
  CL: ['Chile', '🇨🇱'],
  ES: ['Spain', '🇪🇸'],
  VE: ['Venezuela', '🇻🇪'],
  EC: ['Ecuador', '🇪🇨'],
  DO: ['Dominican Republic', '🇩🇴'],
  PR: ['Puerto Rico', '🇵🇷'],
  CU: ['Cuba', '🇨🇺'],
  US: ['United States', '🇺🇸'],
  GB: ['United Kingdom', '🇬🇧'],
  IN: ['India', '🇮🇳'],
  PK: ['Pakistan', '🇵🇰'],
  BD: ['Bangladesh', '🇧🇩'],
  PH: ['Philippines', '🇵🇭'],
  MY: ['Malaysia', '🇲🇾'],
  SG: ['Singapore', '🇸🇬'],
  AE: ['United Arab Emirates', '🇦🇪'],
  SA: ['Saudi Arabia', '🇸🇦'],
  TR: ['Türkiye', '🇹🇷'],
  DE: ['Germany', '🇩🇪'],
  FR: ['France', '🇫🇷'],
  NL: ['Netherlands', '🇳🇱'],
  IT: ['Italy', '🇮🇹'],
  RU: ['Russia', '🇷🇺'],
  CN: ['China', '🇨🇳'],
  JP: ['Japan', '🇯🇵'],
  KR: ['South Korea', '🇰🇷'],
  AU: ['Australia', '🇦🇺'],
};

/** Calling codes longest-first so `1809` wins over `1` and `233` over `23`. */
const CODES_LONGEST_FIRST = Object.keys(CALLING_CODES).sort((a, b) => b.length - a.length);

/**
 * Digits of a WhatsApp JID. Handles `@s.whatsapp.net`, `@c.us`, the `:device`
 * suffix, and the `@lid` form (which carries no phone number at all).
 */
export function phoneFromJid(jid) {
  const raw = String(jid ?? '');
  if (!raw || /@(lid|g\.us|broadcast|newsletter)$/i.test(raw)) return '';
  const local = raw.split('@')[0].split(':')[0].replace(/\D/g, '');
  return local;
}

/** ISO-3166 alpha-2 for a number, or null when the code is not in the table. */
export function countryFromPhone(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (!digits) return null;
  for (const code of CODES_LONGEST_FIRST) {
    if (digits.startsWith(code)) return CALLING_CODES[code];
  }
  return null;
}

/** The language we would default to for a country. Always a supported code. */
export function languageForCountry(country) {
  const iso = String(country || '').toUpperCase();
  if (INDONESIAN.has(iso)) return 'id';
  if (SPANISH.has(iso)) return 'es';
  if (PORTUGUESE.has(iso)) return 'pt';
  return 'en';
}

/** `{ name, flag }` for display, falling back to the bare code. */
export function countryLabel(country) {
  const iso = String(country || '').toUpperCase();
  const [name, flag] = COUNTRY_LABELS[iso] || [iso || 'Unknown', '🌍'];
  return { name, flag };
}

/**
 * Everything a caller needs about one JID.
 *
 * @returns {{ phone: string, callingCode: string|null, country: string|null,
 *             language: string, known: boolean }}
 */
export function detectLocale(jid) {
  const phone = phoneFromJid(jid);
  const country = countryFromPhone(phone);
  const callingCode = country
    ? CODES_LONGEST_FIRST.find((code) => phone.startsWith(code)) || null
    : null;

  return {
    phone,
    callingCode,
    country,
    language: languageForCountry(country),
    known: !!country,
  };
}

/**
 * Persist the detected locale on a user record, once.
 *
 * Called from the message handler on the first message a number ever sends.
 * `phoneJid` lets a LID sender be resolved to a phone number first, so the
 * country is still found when WhatsApp hides the number behind an opaque id.
 * Rules: write only when nothing is stored yet, and never overwrite a language
 * the person picked for themselves (`languageSource: 'user'`). Returns what it
 * decided so the caller can log it; returns null when there is nothing to do.
 */
export function rememberLocale(db, jid, { phoneJid = jid } = {}) {
  if (!db?.getUser || !db?.setUser) return null;
  const known = db.getUser(jid);
  if (known?.country) return null;

  // The record stays keyed by the chat JID (a LID contact keeps its LID key),
  // but the number itself may only be reachable through the PN form.
  const detected = detectLocale(phoneJid);
  if (!detected.known) return null;

  const keepChoice = !!known?.language;
  db.setUser(jid, {
    country: detected.country,
    callingCode: detected.callingCode,
    language: keepChoice ? known.language : detected.language,
    languageSource: keepChoice ? 'user' : 'country',
    localeDetectedAt: Date.now(),
  });

  return { ...detected, language: keepChoice ? known.language : detected.language, keptChoice: keepChoice };
}

export default {
  CALLING_CODES,
  rememberLocale,
  phoneFromJid,
  countryFromPhone,
  languageForCountry,
  countryLabel,
  detectLocale,
};
