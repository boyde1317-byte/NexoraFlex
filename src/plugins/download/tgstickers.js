import { Sticker, StickerTypes } from 'wa-sticker-formatter';
import brand from '../../../config/brand.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Download a Telegram sticker pack as WhatsApp stickers.',
  telegramApiReturnedA: 'Telegram API returned a non-JSON response',
  rateLimitedRetryIn: 'rate limited, retry in {retryAfter}s',
  filePathMissingFrom: 'file_path missing from getFile',
  failed: 'file download failed ({status})',
  telegramStickerDownloadsNeed: '*Telegram sticker downloads need a bot token*\n\nAdd `TELEGRAM_BOT_TOKEN` (or `TG_BOT_TOKEN`) to the service environment — any @BotFather token works, bots can read all public sticker packs.\n\nUsage stays: `{prefix}tgs https://t.me/addstickers/PackName [count]`',
  telegramStickerDownloaderSend: '📥 *Telegram Sticker Downloader*\n\nSend me a public sticker pack link or name:\n\n• `{prefix}tgs https://t.me/addstickers/PackName`\n• `{prefix}tgs PackName`\n• `{prefix}tgs PackName 10` — limit the count\n\nStatic and video stickers are delivered; Lottie (.tgs) packs are skipped.',
  telegramStickersFooter: '{botName} • Telegram Stickers',
  thatDoesnTLook: 'That doesn\'t look like a sticker pack.\n\nUse a link like `https://t.me/addstickers/PackName` or just the pack name.',
  fetching: 'Fetching sticker pack {setName}',
  stickerPackDoesnT: 'Sticker pack `{setName}` doesn\'t exist (or isn\'t public).',
  telegramApiError: 'Telegram API error: {message}',
  stickerPackIsEmpty: 'Sticker pack `{packTitle}` is empty.',
  sendingSummary: '🎞️ *{packTitle}* — {count} sticker(s), sending {count2}{count3}',
  converting: 'Converting sticker {sent}/{count}',
  couldnTDeliverAny: 'Couldn\'t deliver any stickers from `{packTitle}` ({failed} failed). Check the server logs.',
  sentSummary: '✅ Sent {sent} sticker(s) from *{packTitle}*',
  skippedLottie: '⏭️ {count} Lottie (animated vector) sticker(s) skipped — WhatsApp only takes webp',
  failedMidTransfer: '⚠️ {count} failed mid-transfer',
  moreInPack: '📦 {count} more in the pack — `{prefix}tgs {setName} {maxCount}` for the rest',
  useMoreHint: ' (use `{prefix}tgs {setName} <count>` for more)',
};

const DEFAULT_COUNT = 20;
const MAX_COUNT = 30;
const SEND_DELAY_MS = 800; // anti-flood pacing between WhatsApp sends
const FETCH_TIMEOUT_MS = 20000;

function botToken() {
  return process.env.TELEGRAM_BOT_TOKEN || process.env.TG_BOT_TOKEN || '';
}

/** Extract the pack short name from a t.me link or a bare name. */
function extractSetName(input) {
  const link = input.match(/t\.me\/(?:addstickers|stickers)\/([A-Za-z0-9_]+)/i);
  if (link) return link[1];
  const bare = input.match(/^([A-Za-z0-9_]{1,64})$/);
  if (bare) return bare[1];
  return null;
}

/** Telegram Bot API call with error surfacing. */
async function tgApi(token, method, params = {}) {
  const url = new URL(`https://api.telegram.org/bot${token}/${method}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  const json = await res.json().catch(() => null);
  if (!json) throw new Error(TEXT.telegramApiReturnedA);
  if (!json.ok) {
    const desc = json.description || 'unknown Telegram API error';
    if (json.parameters?.retry_after) throw new Error(fill(TEXT.rateLimitedRetryIn, { retryAfter: json.parameters.retry_after }));
    throw new Error(desc);
  }
  return json.result;
}

/** Download one sticker file bytes via getFile. */
async function downloadStickerFile(token, fileId) {
  const file = await tgApi(token, 'getFile', { file_id: fileId });
  if (!file?.file_path) throw new Error(TEXT.filePathMissingFrom);
  const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(fill(TEXT.failed, { status: res.status }));
  return { buffer: Buffer.from(await res.arrayBuffer()), filePath: file.file_path };
}

/** Convert to a WhatsApp-ready sticker buffer. */
async function toWhatsappSticker(buffer, emoji) {
  const sticker = new Sticker(buffer, {
    pack: brand.name,
    author: brand.creator,
    type: StickerTypes.FULL,
    quality: 70,
    ...(emoji ? { categories: [emoji] } : {}),
  });
  return sticker.toBuffer();
}

export default {
  name: 'tgstickers',
  aliases: ['tgs', 'tgsticker', 'stickerpack'],
  category: 'download',
  description: TEXT.description,
  cooldown: 10000,

  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const token = botToken();

    if (!token) {
      return await m.reply.error(
        fill(TEXT.telegramStickerDownloadsNeed, { prefix: p })
      );
    }

    const raw = args.join(' ').trim();
    if (!raw) {
      return await mixedCard(sock, m.from, {
        text: fill(TEXT.telegramStickerDownloaderSend, { prefix: p }),
        footer: fill(TEXT.telegramStickersFooter, { botName: brand.name }),
      }, [], { quoted: m });
    }

    // optional trailing count
    let count = DEFAULT_COUNT;
    let nameInput = raw;
    const countMatch = raw.match(/\s+(\d{1,3})\s*$/);
    if (countMatch) {
      count = Math.max(1, Math.min(parseInt(countMatch[1], 10), MAX_COUNT));
      nameInput = raw.replace(/\s+\d{1,3}\s*$/, '').trim();
    }

    const setName = extractSetName(nameInput);
    if (!setName) {
      return await m.reply.error(
        TEXT.thatDoesnTLook,
      );
    }

    const progress = new DownloadProgress(sock, m.from, m, { intervalMs: 4000 });
    await progress.start(fill(TEXT.fetching, { setName: setName }));

    let pack;
    try {
      pack = await tgApi(token, 'getStickerSet', { name: setName });
    } catch (err) {
      const msg = String(err.message || err);
      if (/STICKERSET_INVALID|not found/i.test(msg)) {
        return await m.reply.error(fill(TEXT.stickerPackDoesnT, { setName: setName }));
      }
      return await m.reply.error(fill(TEXT.telegramApiError, { message: msg }));
    }

    const stickers = pack.stickers || [];
    if (!stickers.length) {
      return await m.reply.error(fill(TEXT.stickerPackIsEmpty, { packTitle: pack.title || setName }));
    }

    const toSend = stickers.slice(0, count);
    let sent = 0;
    let skippedLottie = 0;
    let failed = 0;

    await m.reply.info(
      fill(TEXT.sendingSummary, { packTitle: pack.title || setName, count: stickers.length, count2: toSend.length, count3: stickers.length > toSend.length ? fill(TEXT.useMoreHint, { prefix: p, setName }) : '' })
    );

    for (const sticker of toSend) {
      // Lottie (vector) packs can't be rasterized without a Lottie renderer
      if (sticker.is_animated && !sticker.is_video) {
        skippedLottie += 1;
        continue;
      }
      try {
        await progress.start(fill(TEXT.converting, { sent: sent + 1, count: toSend.length }));
        const { buffer } = await downloadStickerFile(token, sticker.file_id);
        const stickerBuffer = await toWhatsappSticker(buffer, sticker.emoji);
        await sock.sendMessage(m.from, { sticker: stickerBuffer }, { quoted: m });
        sent += 1;
        // pace the sends so WhatsApp doesn't throttle the session
        await new Promise((r) => setTimeout(r, SEND_DELAY_MS));
      } catch (err) {
        failed += 1;
        console.warn('[tgstickers] one sticker failed:', err?.message || err);
      }
    }

    if (sent === 0 && failed > 0) {
      return await m.reply.error(fill(TEXT.couldnTDeliverAny, { packTitle: pack.title || setName, failed: failed }));
    }

    const parts = [fill(TEXT.sentSummary, { sent, packTitle: pack.title || setName })];
    if (skippedLottie) parts.push(fill(TEXT.skippedLottie, { count: skippedLottie }));
    if (failed) parts.push(fill(TEXT.failedMidTransfer, { count: failed }));
    if (stickers.length > toSend.length) parts.push(fill(TEXT.moreInPack, { count: stickers.length - toSend.length, prefix: p, setName, maxCount: MAX_COUNT }));
    return await m.reply.success(parts.join('\n'));
  },
};
