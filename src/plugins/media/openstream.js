import crypto from 'node:crypto';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Find openly licensed movies and anime on Internet Archive.',
  openMedia: 'NEXORA • OPEN MEDIA',
  enterAMovieOr: 'Enter a movie or anime title.',
  internetArchiveReturnedHttp: 'The archive returned an error ({responseStatus}).',
  thisRuntimeDoesNot: 'This feature is not available right now.',
  untitledOpenMediaItem: 'Untitled open-media item',
  invalidArchiveItem: 'That archive item is not valid.',
  theItemDoesNot: 'The item does not declare an allowed license.',
  findingOpenLicenseMedia: 'Finding open-license media…',
  rightsMetadataCheckThe: '🎬 {title}{year}\nRights metadata: {licenseName}. Check the item page for details.\nWatch on Internet Archive: {archiveUrl}\n\nNEXORA FLEX • Open-media discovery',
  usage: 'Usage: {prefix}watch <movie or anime title>\nExample: {prefix}watch A Trip to the Moon',
  notFound: 'No item with eligible Public Domain or Creative Commons rights metadata was found for “{title}”.\n\nNEXORA FLEX only links to openly licensed items on Internet Archive; it does not return unlicensed copies.',
  internetArchiveCouldNot: 'Internet Archive could not be reached right now. Please try again shortly.',
};

const SEARCH_ENDPOINT = 'https://archive.org/advancedsearch.php';
const METADATA_ENDPOINT = 'https://archive.org/metadata/';
const CARD_TITLE = TEXT.openMedia;
const MAX_RESULTS_TO_CHECK = 12;
const MAX_QUERY_LENGTH = 120;

const ALLOWED_LICENSES = new Map([
  ['https://creativecommons.org/publicdomain/mark/1.0/', 'Public Domain Mark 1.0'],
  ['https://creativecommons.org/publicdomain/zero/1.0/', 'CC0 1.0'],
  ['https://creativecommons.org/licenses/publicdomain/', 'Public Domain'],
  ['https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'],
  ['https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0'],
]);

const safeIdentifier = (value) => /^[A-Za-z0-9][A-Za-z0-9._-]{0,149}$/.test(String(value || ''));

function normalizeLicenseUrl(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  const normalized = String(raw || '').trim().toLowerCase().replace(/\/+$/, '') + '/';
  return ALLOWED_LICENSES.has(normalized) ? normalized : null;
}

export function getAllowedLicenseName(value) {
  const url = normalizeLicenseUrl(value);
  return url ? ALLOWED_LICENSES.get(url) : null;
}

export function cleanTitle(value) {
  return String(value || '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_QUERY_LENGTH);
}

export function buildArchiveSearchUrl(query) {
  const title = cleanTitle(query);
  if (!title) throw new Error(TEXT.enterAMovieOr);

  const licenseQuery = [...ALLOWED_LICENSES.keys()]
    .map((licenseUrl) => `licenseurl:"${licenseUrl}"`)
    .join(' OR ');
  const searchQuery = `mediatype:movies AND (${licenseQuery}) AND title:(${title})`;
  const url = new URL(SEARCH_ENDPOINT);
  url.searchParams.set('q', searchQuery);
  url.searchParams.append('fl[]', 'identifier');
  url.searchParams.append('fl[]', 'title');
  url.searchParams.append('fl[]', 'year');
  url.searchParams.set('rows', String(MAX_RESULTS_TO_CHECK));
  url.searchParams.set('page', '1');
  url.searchParams.set('output', 'json');
  return url;
}

async function fetchJson(url, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(fill(TEXT.internetArchiveReturnedHttp, { responseStatus: response.status }));
  return response.json();
}

function firstText(value) {
  const first = Array.isArray(value) ? value[0] : value;
  return String(first || '').trim();
}

/** Search Archive.org and return only items whose item metadata declares an allowed license. */
export async function findOpenMedia(query, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') throw new Error(TEXT.thisRuntimeDoesNot);
  const searchUrl = buildArchiveSearchUrl(query);
  const searchData = await fetchJson(searchUrl, fetchImpl);
  const docs = searchData?.response?.docs;
  if (!Array.isArray(docs)) return null;

  for (const doc of docs.slice(0, MAX_RESULTS_TO_CHECK)) {
    const identifier = String(doc?.identifier || '').trim();
    if (!safeIdentifier(identifier)) continue;

    let itemData;
    try {
      itemData = await fetchJson(`${METADATA_ENDPOINT}${encodeURIComponent(identifier)}`, fetchImpl);
    } catch {
      continue;
    }

    const metadata = itemData?.metadata;
    if (!metadata || String(metadata.mediatype || '').toLowerCase() !== 'movies') continue;
    const licenseUrl = normalizeLicenseUrl(metadata.licenseurl);
    if (!licenseUrl) continue;

    const title = firstText(metadata.title || doc.title) || TEXT.untitledOpenMediaItem;
    const creator = firstText(metadata.creator);
    const year = firstText(metadata.year || doc.year || String(metadata.date || '').match(/\b\d{4}\b/));
    return {
      identifier,
      title: title.slice(0, 180),
      creator: creator.slice(0, 120),
      year: year.slice(0, 12),
      licenseUrl,
      licenseName: ALLOWED_LICENSES.get(licenseUrl),
      archiveUrl: `https://archive.org/details/${identifier}`,
      posterUrl: `https://archive.org/services/img/${identifier}`,
    };
  }

  return null;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);
}

export function buildOpenMediaHtml(item) {
  if (!item || !safeIdentifier(item.identifier)) throw new Error(TEXT.invalidArchiveItem);

  const licenseUrl = normalizeLicenseUrl(item.licenseUrl);
  if (!licenseUrl) throw new Error(TEXT.theItemDoesNot);

  const archiveUrl = `https://archive.org/details/${item.identifier}`;
  const posterUrl = `https://archive.org/services/img/${item.identifier}`;
  const title = escapeHtml(item.title || 'Untitled open-media item');
  const creator = escapeHtml(item.creator || 'Creator not listed');
  const year = escapeHtml(item.year || 'Year not listed');
  const licenseName = escapeHtml(ALLOWED_LICENSES.get(licenseUrl));

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}body{margin:0;padding:12px;background:#070a12;color:#eef2ff;font-family:Arial,Helvetica,sans-serif}
.card{max-width:410px;margin:0 auto;border:1px solid #27314a;border-radius:20px;overflow:hidden;background:linear-gradient(160deg,#151b2c,#0b1020 72%);box-shadow:0 12px 36px #0008}
.art{height:220px;background:linear-gradient(180deg,#0001 38%,#0b1020 100%),url('${posterUrl}') center/cover,#171f32;position:relative}
.brand{position:absolute;left:16px;top:15px;padding:7px 10px;border:1px solid #ffffff2a;border-radius:999px;background:#090d17c9;color:#e7d6ff;font-size:11px;font-weight:700;letter-spacing:1.4px}
.content{padding:2px 18px 18px}.eyebrow{color:#9e7bff;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase}
h1{font-size:23px;line-height:1.2;margin:7px 0 8px;overflow-wrap:anywhere}.meta{color:#aab4ca;font-size:13px;line-height:1.55}
.rights{margin-top:16px;padding:12px;border:1px solid #26334c;border-radius:13px;background:#10182a;color:#dce5ff;font-size:12px;line-height:1.5}
.rights strong{color:#b8f6df}.note{margin:11px 0 15px;color:#aab4ca;font-size:12px;line-height:1.5}
.cta{display:block;padding:13px 15px;border-radius:12px;background:linear-gradient(90deg,#7653ed,#466be9);color:#fff;text-align:center;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.4px}
.footer{margin-top:13px;color:#78859f;font-size:10px;line-height:1.45;text-align:center}
</style>
</head>
<body>
<main class="card">
  <div class="art"><div class="brand">NEXORA FLEX</div></div>
  <section class="content">
    <div class="eyebrow">Open media • Internet Archive</div>
    <h1>${title}</h1>
    <div class="meta">${creator} · ${year}</div>
    <div class="rights"><strong>Rights metadata: ${licenseName}</strong><br>Listed on the Archive item record. Check the item page for the license and attribution details.</div>
    <p class="note">Watch using Internet Archive’s official player. Nexora does not rehost the video.</p>
    <a class="cta" href="${archiveUrl}" target="_blank" rel="noopener noreferrer">OPEN OFFICIAL PLAYER ↗</a>
    <div class="footer">NEXORA FLEX · Open-media discovery</div>
  </section>
</main>
</body>
</html>`;
}

function richSection(html) {
  return {
    view_model: {
      __typename: 'GenAISingleLayoutViewModel',
      primitive: {
        __typename: 'GenAIaeacdsnwHtmlPrimitive',
        trusted_sources: ['archive.org'],
        payload: String(html).trim(),
      },
    },
  };
}

async function relayRichHtml(conn, chat, html) {
  const messageId = crypto.randomUUID();
  const unifiedData = JSON.stringify({ response_id: messageId, sections: [richSection(html)] });
  const content = {
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      botMetadata: { messageDisclaimerText: '', botResponseId: messageId },
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          submessages: [{ messageType: 2, messageText: CARD_TITLE }],
          unifiedResponse: { data: Buffer.from(unifiedData).toString('base64') },
          contextInfo: {
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
            forwardOrigin: 4,
          },
        },
      },
    },
  };
  await conn.relayMessage(chat, content, { messageId });
  await conn.relayMessage(chat, {
    protocolMessage: {
      key: { remoteJid: chat, fromMe: true, id: messageId },
      type: 14,
      editedMessage: content,
      timestampMs: Date.now(),
    },
  }, { additionalAttributes: { edit: '1' } });
}

async function sendRichHtml(conn, message, html) {
  const chat = message.chat || message.key?.remoteJid || message.from;
  let sent = null;

  try {
    sent = await conn.sendAIRich(chat, (rich) => rich.addText(TEXT.findingOpenLicenseMedia), {
      quoted: message,
      bypassDownload: true,
    });
    if (!sent?.key?.id) sent = null;
  } catch {
    sent = null;
  }

  try {
    if (sent && conn.builders?.AIRich) {
      const rich = new conn.builders.AIRich(conn);
      rich.setTitle(CARD_TITLE);
      rich.addSection(richSection(html));
      await rich.sendEdit(chat, sent.key.id);
      return true;
    }

    await conn.sendAIRich(chat, (rich) => {
      rich.setTitle(CARD_TITLE);
      rich.addSection(richSection(html));
    }, { quoted: message });
    return true;
  } catch (error) {
    console.warn('[openstream] Rich HTML send failed; using relay fallback:', error?.message || error);
    try {
      await relayRichHtml(conn, chat, html);
      return true;
    } catch (relayError) {
      console.warn('[openstream] Rich relay fallback failed:', relayError?.message || relayError);
      return false;
    }
  }
}

function plainFallback(item) {
  return fill(TEXT.rightsMetadataCheckThe, { title: item.title, year: item.year ? ` (${item.year})` : '', licenseName: item.licenseName, archiveUrl: item.archiveUrl });
}

export default {
  name: 'watch',
  aliases: ['mstream', 'openstream'],
  category: 'media',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ sock, m, args, prefix }) => {
    const chat = m.chat || m.key?.remoteJid || m.from;
    const input = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
    const title = cleanTitle(input.replace(/^(?:movie|film|anime)\s+/i, ''));
    const p = prefix || '.';

    if (!title) {
      return sock.sendMessage(chat, {
        text: fill(TEXT.usage, { prefix: p }),
      }, { quoted: m });
    }

    try {
      const item = await findOpenMedia(title);
      if (!item) {
        return sock.sendMessage(chat, {
          text: fill(TEXT.notFound, { title: title }),
        }, { quoted: m });
      }

      const html = buildOpenMediaHtml(item);
      const sent = await sendRichHtml(sock, m, html);
      if (!sent) await sock.sendMessage(chat, { text: plainFallback(item) }, { quoted: m });
    } catch (error) {
      console.error('[openstream] lookup failed:', error?.message || error);
      await sock.sendMessage(chat, {
        text: TEXT.internetArchiveCouldNot,
      }, { quoted: m });
    }
  },
};
