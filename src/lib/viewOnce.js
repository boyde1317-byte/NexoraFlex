// Locate view-once media in any envelope shape, and download its bytes.
// The envelope is authoritative; a bare media node's viewOnce flag only
// matters once the envelope has been stripped. Content type comes from
// baileys getContentType(), which skips protocol keys.
import { getContentType, downloadContentFromMessage, downloadMediaMessage } from 'baileys';
import { loadMessage, loadMessageWithBody } from './crmStore.js';

export const VIEW_ONCE_ENVELOPES = Object.freeze([
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
  'viewOnceMessageV3',
]);

const CONTAINERS = Object.freeze([
  'ephemeralMessage',
  'documentWithCaptionMessage',
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
  'viewOnceMessageV3',
]);

export const VIEW_ONCE_MEDIA_TYPES = Object.freeze([
  'imageMessage',
  'videoMessage',
  'audioMessage',
  'pttMessage',
  'stickerMessage',
  'documentMessage',
]);

function contentType(node) {
  if (!node || typeof node !== 'object') return '';
  const type = getContentType(node);
  if (type) return type;
  return Object.keys(node).find((k) => k !== 'messageContextInfo' && k !== 'senderKeyDistributionMessage') || '';
}

export function findViewOnceMedia(message) {
  let node = message;
  let envelope = null;

  for (let depth = 0; node && typeof node === 'object' && depth < 6; depth++) {
    const type = contentType(node);
    if (!type) return null;

    const inner = node[type];

    if (VIEW_ONCE_ENVELOPES.includes(type)) {
      envelope = type;
      node = inner?.message;
      continue;
    }

    if (CONTAINERS.includes(type)) {
      node = inner?.message;
      continue;
    }

    if (VIEW_ONCE_MEDIA_TYPES.includes(type)) {
      if (!inner || typeof inner !== 'object') return null;
      const isViewOnce = envelope ? true : inner.viewOnce === true;
      if (!isViewOnce) return null;
      return { type, msg: inner, isViewOnce: true, envelope, caption: inner.caption || '' };
    }

    return null;
  }
  return null;
}

export function isViewOnceMessage(message) {
  return findViewOnceMedia(message) !== null;
}

export function quotedStanzaId(m) {
  return m?.quoted?.key?.id || null;
}

// ── download (was viewOnceDownload) ──
// A quoted copy often has url/directPath stripped, so the archived
// original is tried too; expired URLs get one manual reupload refresh.

const EXPIRED_MEDIA_STATUSES = new Set([404, 410]);

export function isMediaDownloadable(node) {
  if (!node || typeof node !== 'object') return false;
  const hasUrl = typeof node.url === 'string' && node.url.length > 0;
  const hasDirectPath = typeof node.directPath === 'string' && node.directPath.length > 0;
  const hasKey = !!node.mediaKey;
  return (hasUrl || hasDirectPath) && hasKey;
}

function statusOf(error) {
  return error?.status ?? error?.statusCode ?? error?.output?.statusCode ?? error?.data?.statusCode;
}

function mediaMetadata(node) {
  return {
    hasUrl: typeof node?.url === 'string' && node.url.length > 0,
    hasDirectPath: typeof node?.directPath === 'string' && node.directPath.length > 0,
    hasMediaKey: !!node?.mediaKey,
  };
}

function safeErrorMessage(error) {
  return String(error?.message || error || 'Unknown error')
    .replace(/https?:\/\/\S+/gi, '[redacted URL]')
    .slice(0, 240);
}

function recordDiagnostic(diagnostics, stage, outcome, reason, error) {
  const entry = { stage, outcome };
  if (reason) entry.reason = reason;
  if (error) {
    entry.errorName = typeof error.name === 'string' ? error.name.slice(0, 80) : 'Error';
    entry.errorMessage = safeErrorMessage(error);
    const status = statusOf(error);
    if (status !== undefined && status !== null) entry.status = status;
  }
  diagnostics.push(entry);
}

async function downloadMessage(message, sock, diagnostics, stage) {
  let reuploadRequested = false;
  let candidate = message;
  const canRefresh = typeof sock?.updateMediaMessage === 'function';
  const reuploadRequest = canRefresh
    ? async (staleMessage) => {
        reuploadRequested = true;
        return await sock.updateMediaMessage(staleMessage);
      }
    : undefined;

  try {
    const buffer = await downloadMediaMessage(
      message,
      'buffer',
      {},
      reuploadRequest ? { reuploadRequest } : {}
    );
    if (buffer && buffer.length) return buffer;
    recordDiagnostic(diagnostics, stage, 'empty', 'download_returned_no_bytes');
  } catch (error) {
    recordDiagnostic(diagnostics, stage, 'error', 'download_threw', error);

    if (canRefresh && !reuploadRequested && EXPIRED_MEDIA_STATUSES.has(statusOf(error))) {
      try {
        const refreshed = await reuploadRequest(message);
        if (!refreshed) {
          recordDiagnostic(diagnostics, `${stage} after media refresh`, 'empty', 'media_refresh_returned_no_message');
        } else {
          candidate = refreshed;
          const buffer = await downloadMediaMessage(refreshed, 'buffer', {}, {});
          if (buffer && buffer.length) return buffer;
          recordDiagnostic(diagnostics, `${stage} after media refresh`, 'empty', 'refreshed_download_returned_no_bytes');
        }
      } catch (refreshError) {
        recordDiagnostic(diagnostics, `${stage} after media refresh`, 'error', 'media_refresh_or_retry_threw', refreshError);
      }
    }
  }

  const streamed = await downloadMediaStream(candidate?.message, diagnostics, `${stage} direct stream`);
  if (streamed) return streamed;
  return null;
}

function mediaEntry(message) {
  const content = message?.message || message;
  if (!content || typeof content !== 'object') return null;
  for (const [type, streamType] of [
    ['imageMessage', 'image'],
    ['videoMessage', 'video'],
    ['audioMessage', 'audio'],
    ['pttMessage', 'audio'],
    ['stickerMessage', 'sticker'],
    ['documentMessage', 'document'],
  ]) {
    if (content[type]) return { media: content[type], streamType };
  }
  return null;
}

async function downloadMediaStream(message, diagnostics, stage) {
  const entry = mediaEntry(message);
  if (!entry) {
    recordDiagnostic(diagnostics, stage, 'skipped', 'media_node_missing');
    return null;
  }
  try {
    const stream = await downloadContentFromMessage(entry.media, entry.streamType);
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const buffer = Buffer.concat(chunks);
    if (buffer.length) return buffer;
    recordDiagnostic(diagnostics, stage, 'empty', 'stream_returned_no_bytes');
  } catch (error) {
    recordDiagnostic(diagnostics, stage, 'error', 'stream_download_threw', error);
  }
  return null;
}

export async function downloadArchivedMedia(stanzaId, chat, sock, diagnostics = []) {
  if (!stanzaId) {
    recordDiagnostic(diagnostics, 'archive lookup', 'skipped', 'missing_quoted_stanza_id');
    return null;
  }

  let original = null;
  try {
    original =
      (chat ? loadMessageWithBody(stanzaId, chat) : null)
      || loadMessageWithBody(stanzaId)
      || (chat ? loadMessage(stanzaId, chat) : null)
      || loadMessage(stanzaId);
  } catch (error) {
    recordDiagnostic(diagnostics, 'archive lookup', 'error', 'archive_lookup_threw', error);
    return null;
  }

  if (!original) {
    recordDiagnostic(diagnostics, 'archive lookup', 'not_found', 'archived_message_not_found');
    return null;
  }
  if (!original.message) {
    recordDiagnostic(diagnostics, 'archive lookup', 'incomplete', 'archived_message_has_no_body');
    return null;
  }
  return await downloadMessage(original, sock, diagnostics, 'archived original');
}

export async function downloadViewOnceMedia(m, mediaNode, sock, context = {}) {
  const diagnostics = [];
  const metadata = mediaMetadata(mediaNode);
  const preferArchive = context.preferArchive === true;
  let archiveAttempted = false;

  if (preferArchive) {
    archiveAttempted = true;
    const archived = await downloadArchivedMedia(m?.quoted?.key?.id, m?.from, sock, diagnostics);
    if (archived) return archived;
  }

  if (!mediaNode || typeof mediaNode !== 'object') {
    recordDiagnostic(diagnostics, 'quoted copy', 'skipped', 'view_once_media_node_missing');
  } else if (!isMediaDownloadable(mediaNode)) {
    recordDiagnostic(diagnostics, 'quoted copy', 'skipped', 'incomplete_media_metadata', null);
    diagnostics[diagnostics.length - 1].metadata = metadata;
  } else if (typeof m?.quoted?.download !== 'function') {
    recordDiagnostic(diagnostics, 'quoted copy', 'skipped', 'quoted_download_method_unavailable');
  } else {
    try {
      const buffer = await m.quoted.download();
      if (buffer && buffer.length) return buffer;
      recordDiagnostic(diagnostics, 'quoted copy', 'empty', 'quoted_download_returned_no_bytes');
    } catch (error) {
      recordDiagnostic(diagnostics, 'quoted copy', 'error', 'quoted_download_threw', error);
    }
  }

  if (!archiveAttempted) {
    const archived = await downloadArchivedMedia(m?.quoted?.key?.id, m?.from, sock, diagnostics);
    if (archived) return archived;
  }

  const failure = {
    command: context.command || 'unknown',
    mediaType: context.mediaType || 'unknown',
    quotedStanzaIdPresent: Boolean(m?.quoted?.key?.id),
    quotedMediaMetadata: metadata,
    attempts: diagnostics,
  };
  console.warn(`[view-once] Media download failed: ${JSON.stringify(failure)}`);
  return null;
}
