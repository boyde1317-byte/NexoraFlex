import { downloadMediaMessage } from 'baileys';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Bundle all stickers in this group into a sticker pack named nexora (styled font).",
  noCachedMessagesGroup: "No cached messages for this group yet. Stickers are collected from the bot’s live message cache — send or quote some stickers first, then try again.",
  noStickersFoundScanned: "No stickers found — scanned {size} cached messages. Note: stickers sent before the bot (re)started or older than the last ~500 messages aren't in the live cache; ask the group to re-send them, then try again.",
  collectingCountStickerPlural: "Collecting {count} sticker{plural} into pack *{nexoraLabel}…*",
  allStickerDownloadsFailed: "All sticker downloads failed — they may be expired media. Ask someone to re-send a sticker and try again.",
  stickerPackNexoraLabel: "Sticker pack *{nexoraLabel}* sent with {count} sticker{plural} ✓",
  fromOthersFromGroup: `
• {fromOthers} from the group, {fromBot} from the bot`,
  failedStickerPluralCould: `
⚠️ {failed} sticker{plural} could not be downloaded (expired media)`,
  cappedAtMaxWhatsapp: `
⚠️ Capped at {max} (WhatsApp pack limit) — {count} unique stickers were found`,
  tapPackCardHit: `
_Tap the pack card and hit *Add to favorites* to save it._`,
  stickerPackSendFailed: "Sticker pack send failed: {err}",
  takeallTitle: ".TAKEALL",
};

const MAX_PACK = 60; // fork/WhatsApp hard limit for stickerPackMessage

const stickerHash = (stickerMsg) => {
  const raw = stickerMsg?.fileSha256 ?? stickerMsg?.mediaKey ?? null;
  if (!raw) return null;
  return Buffer.isBuffer(raw) ? raw.toString('base64') : String(raw);
};

export default {
  name: 'takeall',
  aliases: ['packall', 'stealpack'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true,
  },
  cooldown: 10000,
  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';

    if (!m.isGroup) {
      return await m.reply.info(strings.permissions.groupOnly, TEXT.takeallTitle);
    }

    const store = sock.opts?.messageStore;
    const chatMsgs = store?.get(m.from);
    if (!chatMsgs || chatMsgs.size === 0) {
      return await m.reply.info(
        TEXT.noCachedMessagesGroup,
        TEXT.takeallTitle
      );
    }

    // 1. Collect unique sticker messages from the group's cached history
    //
    // Stickers from OTHER users frequently arrive wrapped in
    // ephemeralMessage / viewOnceMessage(V2) / editedMessage envelopes
    // (especially in groups with disappearing messages on), while the
    // bot's own sends usually land as plain top-level stickerMessage —
    // which is why the old top-level-only scan behaved as if it could
    // "only see the bot's stickers". Unwrap before matching.
    const unwrapSticker = (message) => {
      let current = message;
      for (let hop = 0; hop < 4 && current; hop++) {
        if (current.stickerMessage) return current.stickerMessage;
        const next =
          current.ephemeralMessage?.message ??
          current.viewOnceMessage?.message ??
          current.viewOnceMessageV2?.message ??
          current.viewOnceMessageV2Extension?.message ??
          current.documentWithCaptionMessage?.message ??
          current.editedMessage?.message ??
          null;
        if (!next) break;
        current = next;
      }
      return null;
    };

    const seen = new Set();
    const stickerMessages = [];
    for (const msg of chatMsgs.values()) {
      const stickerMsg = unwrapSticker(msg?.message);
      if (!stickerMsg) continue;

      const hash = stickerHash(stickerMsg);
      if (hash) {
        if (seen.has(hash)) continue;
        seen.add(hash);
      }
      stickerMessages.push({ msg, stickerMsg });
    }

    if (stickerMessages.length === 0) {
      return await m.reply.info(
        fill(TEXT.noStickersFoundScanned, { size: chatMsgs.size }),
        TEXT.takeallTitle
      );
    }

    const truncated = stickerMessages.length > MAX_PACK;
    const toFetch = stickerMessages.slice(0, MAX_PACK);

    const status = await m.reply.info(
      fill(TEXT.collectingCountStickerPlural, { count: toFetch.length, plural: toFetch.length > 1 ? 's' : '', nexoraLabel: toSmallcaps('nexora') }),
      TEXT.takeallTitle
    );

    // 2. Download each sticker
    const buffers = [];
    let failed = 0;
    for (const { msg, stickerMsg } of toFetch) {
      try {
        // Re-wrap the unwrapped sticker at top level so downloadMediaMessage
        // resolves it regardless of the envelope it originally arrived in.
        const dlMsg = { key: msg.key, message: { stickerMessage: stickerMsg } };
        const buffer = await downloadMediaMessage(dlMsg, 'buffer', {}, {
          logger: () => {},
          reuploadRequest: sock.updateMediaMessage,
        });
        if (buffer && buffer.length > 0) buffers.push(buffer);
        else failed++;
      } catch (_) {
        failed++;
      }
    }

    if (buffers.length === 0) {
      return await m.reply.error(
        TEXT.allStickerDownloadsFailed
      );
    }

    // 3. Send the sticker pack via the fork's native support
    //    ({ stickers, cover, name, publisher, description } → stickerPackMessage)
    try {
      await sock.sendMessage(m.from, {
        stickers: buffers.map((buf) => ({ data: buf })),
        cover: buffers[0],
        name: toSmallcaps('nexora'),
        publisher: 'NEXORA MD',
        description: `All stickers from the group • ${buffers.length} stickers`,
      });

      if (status?.key?.id) {
        await sock.sendMessage(m.from, { delete: status.key });
      }

      const fromOthers = toFetch.filter(({ msg }) => !msg?.key?.fromMe).length;
      const fromBot = toFetch.length - fromOthers;
      let summary = fill(TEXT.stickerPackNexoraLabel, { nexoraLabel: toSmallcaps('nexora'), count: buffers.length, plural: buffers.length > 1 ? 's' : '' });
      summary += fill(TEXT.fromOthersFromGroup, { fromOthers: fromOthers, fromBot: fromBot });
      if (failed > 0) summary += fill(TEXT.failedStickerPluralCould, { failed: failed, plural: failed > 1 ? 's' : '' });
      if (truncated) summary += fill(TEXT.cappedAtMaxWhatsapp, { max: MAX_PACK, count: stickerMessages.length });
      summary += TEXT.tapPackCardHit;
      await m.reply.success(summary);
    } catch (err) {
      console.error('[TAKEALL] Failed to send sticker pack:', err);
      await m.reply.error(fill(TEXT.stickerPackSendFailed, { err: (err?.message || err) }));
    }
  },
};
