import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { selectMenu, mixedCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Uploads any media (image, video, audio, sticker, document) to a public host and returns a direct URL.',
  label: 'Catbox (permanent)',
  error: 'Catbox returned {status}.',
  error2: 'Catbox rejected the upload: {url}',
  message: 'Permanent — never expires.',
  label2: 'Litterbox (temporary Catbox CDN)',
  error3: 'Litterbox returned {status}.',
  error4: 'Litterbox rejected the upload: {url}',
  message2: 'Temporary — expires in {time}.',
  label3: '0x0.st (CDN)',
  error5: '0x0.st returned {status}.',
  error6: '0x0.st rejected the upload: {url}',
  message3: 'CDN-hosted — retention varies with file size/traffic.',
  label4: 'Uguu (temporary CDN)',
  error7: 'Uguu returned {status}.',
  error8: 'Uguu rejected the upload: {url}',
  message4: 'Temporary — expires after ~48 hours.',
  label5: 'tmpfiles.org',
  error9: 'tmpfiles.org returned {status}.',
  error10: 'tmpfiles.org: upload succeeded but no URL returned.',
  message5: 'Temporary — expires after ~60 minutes.',
  text: '☁️ *Choose an upload provider*',
  footer: 'Pick a host — upload starts instantly.',
  title: '📦 Select Provider',
  title2: '♾️ Permanent',
  title3: 'Catbox',
  rowDescription: 'Permanent — never expires',
  title4: '⏳ Temporary',
  title5: 'Litterbox · 1h',
  rowDescription2: 'Catbox temp CDN — 1 hour',
  title6: 'Litterbox · 24h',
  rowDescription3: 'Catbox temp CDN — 24 hours',
  title7: 'Uguu',
  rowDescription4: 'Temp CDN — ~48 hours',
  rowDescription5: 'Temp — ~60 minutes',
  title8: '⚡ CDN',
  title9: '0x0.st',
  rowDescription6: 'Minimalist CDN — retention varies',
  label6: '🚀 Auto (best first)',
  label7: '❌ Cancel',
  message6: '🗑️ Pending upload cancelled — stashed media dropped.',
  message7: 'Nothing to cancel — no pending media.',
  message8: 'TOURL',
  error11: 'Unknown host "{hostArg}".\n\nAvailable: {value}',
  replyHint: 'Reply to or send any media with `{prefix}tourl` — you\'ll get a provider picker.\n\nSupported media: image, video, audio, sticker, document.\n\nSkip the picker:\n• `{prefix}tourl auto` — tries hosts in default order ({value})\n• `{prefix}tourl <host>` — force a host ({value2})\n• `{prefix}tourl litterbox <1h|12h|24h|72h>` — temp host with expiry',
  message9: 'MEDIA → URL',
  failed: 'Could not download the media. Try again.',
  tooBig: 'File too large. Maximum upload size is {max} MB.',
  failed2: 'All upload hosts failed.\n{value}',
  message11: '📁 Type   : {type}',
  message12: '📏 Size   : {value} KB',
  message13: '🌐 Host   : {value}',
  message14: '🔗 URL    : {url}',
  failed3: '_Fell back after: {length} host(s) failed._',
  title10: '🔗 MEDIA UPLOADED',
  footer2: '{botName} Uploads',
  label8: '🌐 Open in app',
  title11: 'Uploaded file',
  label9: '📋 Copy URL',
  noResponse: 'no response',
};

const SUPPORTED = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'];

const LITTERBOX_TIMES = new Set(['1h', '12h', '24h', '72h']);

const HOSTS = {
  catbox: {
    label: TEXT.label,
    async upload(buffer, filename, mime) {
      const form = new FormData();
      form.append('reqtype', 'fileupload');
      form.append('fileToUpload', new Blob([buffer], { type: mime }), filename);

      const res = await fetch('https://catbox.moe/user/api.php', {
        method: 'POST',
        body:   form,
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(fill(TEXT.error, { status: res.status }));
      const url = (await res.text()).trim();
      if (!url.startsWith('http')) throw new Error(fill(TEXT.error2, { url: url || TEXT.noResponse }));
      return { url, note: TEXT.message };
    },
  },

  litterbox: {
    label: TEXT.label2,
    async upload(buffer, filename, mime, extra = {}) {
      const time = LITTERBOX_TIMES.has(extra.time) ? extra.time : '1h';
      const form = new FormData();
      form.append('reqtype', 'fileupload');
      form.append('time', time);
      form.append('fileToUpload', new Blob([buffer], { type: mime }), filename);

      const res = await fetch('https://litterbox.catbox.moe/resources/internals/api.php', {
        method: 'POST',
        body:   form,
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(fill(TEXT.error3, { status: res.status }));
      const url = (await res.text()).trim();
      if (!url.startsWith('http')) throw new Error(fill(TEXT.error4, { url: url || TEXT.noResponse }));
      return { url, note: fill(TEXT.message2, { time }) };
    },
  },

  cdn: {
    label: TEXT.label3,
    async upload(buffer, filename, mime) {
      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mime }), filename);

      const res = await fetch('https://0x0.st', {
        method: 'POST',
        body:   form,
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(fill(TEXT.error5, { status: res.status }));
      const url = (await res.text()).trim();
      if (!url.startsWith('http')) throw new Error(fill(TEXT.error6, { url: url || TEXT.noResponse }));
      return { url, note: TEXT.message3 };
    },
  },

  uguu: {
    label: TEXT.label4,
    async upload(buffer, filename, mime) {
      const form = new FormData();
      form.append('files[]', new Blob([buffer], { type: mime }), filename);

      const res = await fetch('https://uguu.se/upload?output=text', {
        method: 'POST',
        body:   form,
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(fill(TEXT.error7, { status: res.status }));
      const url = (await res.text()).trim().split('\n')[0];
      if (!url.startsWith('http')) throw new Error(fill(TEXT.error8, { url: url || TEXT.noResponse }));
      return { url, note: TEXT.message4 };
    },
  },

  tmpfiles: {
    label: TEXT.label5,
    async upload(buffer, filename, mime) {
      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mime }), filename);

      const res = await fetch('https://tmpfiles.org/api/v1/upload', {
        method: 'POST',
        body:   form,
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(fill(TEXT.error9, { status: res.status }));
      const json = await res.json();
      const pageUrl = json?.data?.url;
      if (!pageUrl) throw new Error(TEXT.error10);
      const url = pageUrl.replace('tmpfiles.org/', 'tmpfiles.org/dl/');
      return { url, note: TEXT.message5 };
    },
  },
  quax: {
    label: 'Qu.ax (30 days)',
    async upload(buffer, filename, mime) {
      const form = new FormData();
      form.append('files[]', new Blob([buffer], { type: mime }), filename);
      const res = await fetch('https://qu.ax/upload.php', { method: 'POST', body: form, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`Qu.ax returned ${res.status}.`);
      const json = await res.json().catch(() => null);
      const url = json?.files?.[0]?.url;
      if (!url) throw new Error('Qu.ax rejected the upload.');
      return { url, note: 'Expires in ~30 days.' };
    },
  },

  pone: {
    label: 'Pone (permanent)',
    async upload(buffer, filename, mime) {
      const form = new FormData();
      form.append('files[]', new Blob([buffer], { type: mime }), filename);
      const res = await fetch('https://pone.rs/upload.php?output=json', {
        method: 'POST', body: form, signal: AbortSignal.timeout(30000),
        headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36' },
      });
      if (!res.ok) throw new Error(`Pone returned ${res.status}.`);
      const json = await res.json().catch(() => null);
      const url = json?.files?.[0]?.url;
      if (!url) throw new Error('Pone rejected the upload.');
      return { url, note: TEXT.message };
    },
  },

  top4top: {
    label: 'Top4top (permanent)',
    async upload(buffer, filename, mime) {
      const form = new FormData();
      form.append('file_0_', new Blob([buffer], { type: mime }), filename);
      form.append('submitr', '[ رفع الملفات ]');
      const res = await fetch('https://top4top.io/index.php', {
        method: 'POST', body: form, signal: AbortSignal.timeout(30000),
        headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 10)' },
      });
      if (!res.ok) throw new Error(`Top4top returned ${res.status}.`);
      const html = await res.text();
      const url = html.match(/https:\/\/[a-z0-9-]+\.top4top\.io\/[^"'\s]+/)?.[0];
      if (!url) throw new Error('Top4top rejected the upload.');
      return { url, note: TEXT.message };
    },
  },

  github: {
    label: 'GitHub (permanent)',
    async upload(buffer, filename) {
      const token = process.env.GITHUB_TOKEN;
      const repo = process.env.TOURL_GITHUB_REPO || 'boyde1317-byte/NexoraFlex';
      if (!token) throw new Error('GITHUB_TOKEN not set.');
      const path = `uploads/${Date.now()}-${filename}`;
      const res = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {
        method: 'PUT',
        signal: AbortSignal.timeout(30000),
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: `tourl upload ${filename}`, content: buffer.toString('base64') }),
      });
      if (!res.ok) throw new Error(`GitHub returned ${res.status}.`);
      return { url: `https://raw.githubusercontent.com/${repo}/main/${path}`, note: TEXT.message };
    },
  },

};

// Default try order when no host is forced: permanent/reliable first, then
// temporary CDNs, tmpfiles last (shortest-lived).
const HOST_ORDER = ['catbox', 'pone', 'quax', 'top4top', 'litterbox', 'cdn', 'uguu', 'tmpfiles', 'github'];

// When `.tourl` is sent on media WITHOUT a host, we show a provider picker.
// Tapping a pill dispatches `.tourl <host>` as a NEW message — which no longer
// quotes the media. So we stash the serialized media target (small: media
// protos hold a URL + keys, not bytes) against (chat, sender) with a TTL, and
// the follow-up `.tourl <host>` pulls it back out.
const PENDING_TTL_MS = 10 * 60 * 1000; // 10 minutes
const pendingMedia = new Map(); // `${from}:${sender}` → { target, ts }

function pendingKey(m) {
  return `${m.from}:${m.sender}`;
}

function stashPending(m, target) {
  // Prune stale entries so the Map never grows unbounded.
  const now = Date.now();
  for (const [k, v] of pendingMedia) {
    if (now - v.ts > PENDING_TTL_MS) pendingMedia.delete(k);
  }
  pendingMedia.set(pendingKey(m), { target, ts: now });
}

function takePending(m) {
  const entry = pendingMedia.get(pendingKey(m));
  if (!entry) return null;
  pendingMedia.delete(pendingKey(m));
  if (Date.now() - entry.ts > PENDING_TTL_MS) return null;
  return entry.target;
}

/**
 * Send the provider picker (proven single_select via selectMenu).
 * Each row id IS the command the pill tap dispatches.
 */
async function sendProviderPicker(sock, m) {
  await selectMenu(
    sock,
    m.from,
    {
      text:  TEXT.text,
      footer: TEXT.footer,
    },
    TEXT.title,
    [
      {
        title: TEXT.title2,
        rows: [
          { id: '.tourl catbox', title: TEXT.title3, description: TEXT.rowDescription },
        ],
      },
      {
        title: TEXT.title4,
        rows: [
          { id: '.tourl litterbox 1h',  title: TEXT.title5,  description: TEXT.rowDescription2 },
          { id: '.tourl litterbox 24h', title: TEXT.title6, description: TEXT.rowDescription3 },
          { id: '.tourl uguu',          title: TEXT.title7,            description: TEXT.rowDescription4 },
          { id: '.tourl tmpfiles',      title: TEXT.label5,    description: TEXT.rowDescription5 },
        ],
      },
      {
        title: TEXT.title8,
        rows: [
          { id: '.tourl cdn', title: TEXT.title9, description: TEXT.rowDescription6 },
        ],
      },
    ],
    [
      { kind: 'action', label: TEXT.label6, cmd: '.tourl auto' },
      { kind: 'action', label: TEXT.label7,           cmd: '.tourl cancel' },
    ],
    { quoted: m }
  );
}

export default {
  name: 'tourl',
  aliases: ['geturl', 'mediaurl', 'uploadmedia', 'fileurl'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    let target = SUPPORTED.includes(m.quoted?.type) ? m.quoted
               : SUPPORTED.includes(m.type)         ? m
               : null;

    // Special args (dispatched by picker taps or power users):
    //   auto   → upload now, trying hosts in default order (no picker)
    //   cancel → drop the stashed media, abort
    // A known host name forces that host directly.
    const hostArg = args[0]?.toLowerCase();
    const special = hostArg === 'auto' || hostArg === 'cancel';

    if (hostArg === 'cancel') {
      const had = pendingMedia.delete(pendingKey(m));
      return await m.reply.info(
        had ? TEXT.message6
            : TEXT.message7,
        TEXT.message8
      );
    }

    const forcedHost = hostArg && HOSTS[hostArg] ? hostArg : null;
    if (hostArg && !forcedHost && !special) {
      return await m.reply.error(
        fill(TEXT.error11, { hostArg, value: Object.keys(HOSTS).join(', ') })
      );
    }
    const litterboxTime = forcedHost === 'litterbox' ? args[1]?.toLowerCase() : undefined;

    // Fresh media in the reply wins; otherwise fall back to media stashed by
    // a previous picker flow (tap dispatches a new message that doesn't
    // quote the media).
    if (!target) {
      target = takePending(m) || null;
    }

    if (!target) {
      return await m.reply.info(
        fill(TEXT.replyHint, { prefix: p, value: HOST_ORDER.map(h => HOSTS[h].label).join(' → '), prefix: p, value2: Object.keys(HOSTS).join(', '), prefix: p }),
        TEXT.message9
      );
    }


    await withReactionStatus(m, async () => {
      // NOTE: `sock` (the Baileys socket) has no `downloadMediaMessage` method —
      // that's a top-level export of the `baileys` package, not a socket method.
      // serializer.js already wires a correct `.download()` helper onto both `m`
      // and `m.quoted` (using the real `downloadMediaMessage(msg, 'buffer', {})`
      // export under the hood), so reuse that instead of calling a method that
      // doesn't exist on `sock`.
      const buffer = await target.download().catch(() => null);
      if (!buffer) throw new Error(TEXT.failed);

      if (buffer.length > 15 * 1024 * 1024) {
        throw new Error(fill(TEXT.tooBig, { max: 15 }));
      }

      const typeMap = {
        imageMessage:    { ext: 'jpg', mime: 'image/jpeg' },
        videoMessage:    { ext: 'mp4', mime: 'video/mp4' },
        audioMessage:    { ext: 'ogg', mime: 'audio/ogg' },
        documentMessage: { ext: 'bin', mime: 'application/octet-stream' },
        stickerMessage:  { ext: 'webp', mime: 'image/webp' },
      };
      const { ext, mime } = typeMap[target.type] ?? { ext: 'bin', mime: 'application/octet-stream' };
      const filename = `nexora_${Date.now()}.${ext}`;

      const tryOrder = forcedHost ? [forcedHost] : HOST_ORDER;
      const results = await Promise.all(tryOrder.map(async key => {
        try {
          const r = await HOSTS[key].upload(buffer, filename, mime, { time: litterboxTime });
          return { key, ...r };
        } catch (err) {
          return { key, error: err.message };
        }
      }));
      const ok = results.filter(r => r.url);
      if (!ok.length) {
        throw new Error(fill(TEXT.failed2, { value: results.map(r => `${HOSTS[r.key].label}: ${r.error}`).join('\n') }));
      }
      const lines = [
        fill(TEXT.message11, { type: target.type.replace('Message', '') }),
        fill(TEXT.message12, { value: (buffer.length / 1024).toFixed(1) }),
        '',
        ...results.map(r => r.url
          ? `🌐 *${HOSTS[r.key].label}*\n${r.url}\n_${r.note}_`
          : `❌ *${HOSTS[r.key].label}* — ${r.error}`),
      ];
      const output = asciiBuilder.box(TEXT.title10, lines);
      await mixedCard(sock, m.from, { text: output, footer: fill(TEXT.footer2, { botName: brand.name }) }, [
        { kind: 'webview', label: TEXT.label8, url: ok[0].url, title: TEXT.title11 },
        { kind: 'copy', label: TEXT.label9, value: ok[0].url },
      ], { quoted: m, contextInfo: buildEnrichedContextInfo() });
    });
  }
};
