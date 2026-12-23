// socket.js — merged from socketTargets, botScope, deviceCache,
// outgoingCache, whatsappInventory.

// --- socketTargets: target/reason parsing for socket-feature commands ---

export const REPORT_REASONS = ['spam', 'harassment', 'impersonation', 'scam', 'other'];

// Bare numbers (6+ digits) become phone JIDs; '@' input passes through with
// the device suffix stripped. Short numbers are counts elsewhere, not JIDs.
export function normalizeJidInput(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let s = raw.trim();
  if (!s) return null;
  if (s.startsWith('@')) s = s.slice(1);
  if (s.includes('@')) {
    const [user, domain] = s.split('@');
    if (!user || !domain) return null;
    return `${user.split(':')[0]}@${domain}`;
  }
  const digits = s.replace(/[^0-9]/g, '');
  if (digits.length < 6) return null;
  return `${digits}@s.whatsapp.net`;
}

// Mention first, then quoted sender, then first target-like argument.
export function resolveTargetJid(m, args = []) {
  if (Array.isArray(m?.mentioned) && m.mentioned.length > 0) return m.mentioned[0];
  if (m?.quoted?.sender) return m.quoted.sender;
  for (const arg of args) {
    const jid = normalizeJidInput(arg);
    if (jid) return jid;
  }
  return null;
}

// First reason-like argument wins; default is 'spam'.
export function parseReportReason(args = []) {
  for (const arg of args) {
    const v = String(arg).toLowerCase();
    if (REPORT_REASONS.includes(v)) return v;
  }
  return 'spam';
}

export function normalizeUsername(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/^@+/, '').trim();
}

// Guard for sockets running an older baileys without the r22 surface.
export function hasSocketMethod(sock, method) {
  return Boolean(sock) && typeof sock[method] === 'function';
}

// --- botScope: stable namespace so state doesn't leak between bots ---

export function getBotScope(sock) {
  const raw = sock?._nexoraSessionPhone || sock?.user?.id || '';
  const value = String(raw)
    .split(':')[0]
    .split('@')[0]
    .replace(/[^0-9A-Za-z_-]/g, '');

  return value || 'main';
}

// Cooldowns must not leak between linked accounts: scope by socket
// instance as well as phone, so two sessions never share a key even
// if their phone/scope strings collide.
const cooldownScopes = new WeakMap();
let cooldownScopeSeq = 0;
export function getCooldownScope(sock) {
  if (!sock || typeof sock !== 'object') return getBotScope(sock);
  if (!cooldownScopes.has(sock)) {
    cooldownScopes.set(sock, `${getBotScope(sock)}#${++cooldownScopeSeq}`);
  }
  return cooldownScopes.get(sock);
}

// --- deviceCache: per-sender last-seen device metadata (for .device) ---
// Observed from real traffic: ':N' device index (0 = primary phone,
// N>0 = linked device), msg-id prefix, sender-key/deviceListMetadata presence.

const deviceCacheMap = new Map(); // normalized jid -> entry
const DEVICE_CACHE_MAX = 2000;

export function deviceIndexOf(rawJid) {
  const m = rawJid?.match(/:(\d+)@/);
  return m ? parseInt(m[1], 10) : null;
}

// Takes the RAW message (serializer strips the device suffix).
export function rememberDevice(rawMessage) {
  try {
    const key = rawMessage?.key;
    if (!key?.remoteJid) return;
    const rawJid = key.participant || (key.fromMe ? rawMessage.sock?.user?.id : '') || key.remoteJid;
    if (!rawJid || !rawJid.includes('@')) return;
    const norm = rawJid.split(':')[0] + (rawJid.includes('@lid') ? '@lid' : '@s.whatsapp.net');
    const msg = rawMessage.message || {};

    deviceCacheMap.set(norm, {
      rawJid,
      deviceIndex: deviceIndexOf(rawJid),
      msgId: key.id || '',
      msgIdPrefix: (key.id || '').slice(0, 6),
      hasSenderKey: !!msg.senderKeyDistributionMessage,
      hasDeviceListMeta: !!(msg.messageContextInfo?.deviceListMetadata
        || msg.senderKeyDistributionMessage?.messageContextInfo?.deviceListMetadata),
      pushName: rawMessage.pushName || '',
      lastType: Object.keys(msg)[0] || '',
      ts: Date.now(),
    });

    if (deviceCacheMap.size > DEVICE_CACHE_MAX) {
      const oldest = deviceCacheMap.keys().next().value;
      deviceCacheMap.delete(oldest);
    }
  } catch (_) { /* never break the pipeline over bookkeeping */ }
}

export function getDeviceInfo(jid) {
  return deviceCacheMap.get(jid) || null;
}

export function lastSeenAgo(jid) {
  const e = deviceCacheMap.get(jid);
  return e ? Date.now() - e.ts : null;
}

// --- outgoingCache: ids of everything the bot sends, per chat (for .delall) ---
// Incoming-only messageStore never sees own sends, and rich sends ride
// relayMessage, so both surfaces are wrapped. Delete/react sends are skipped.
// In-memory only: 300 ids/chat, 50 chats, 7-day TTL.

const OUTGOING_MAX_PER_CHAT = 300;
const OUTGOING_MAX_CHATS = 50;
const OUTGOING_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const outgoingCacheMap = new Map();

function evictStaleOutgoing(jid) {
  const list = outgoingCacheMap.get(jid);
  if (!list) return;
  const cutoff = Date.now() - OUTGOING_TTL_MS;
  while (list.length && list[0].ts < cutoff) list.shift();
  if (!list.length) outgoingCacheMap.delete(jid);
}

export function recordOutgoing(jid, id) {
  if (!jid || !id) return;
  if (typeof jid !== 'string' || jid === '@s.whatsapp.net') return;
  if (!outgoingCacheMap.has(jid)) {
    if (outgoingCacheMap.size >= OUTGOING_MAX_CHATS) {
      let oldestJid = null;
      let oldestTs = Infinity;
      for (const [j, list] of outgoingCacheMap) {
        const ts = list.length ? Math.min(...list.map(e => e.ts)) : Infinity;
        if (ts < oldestTs) { oldestTs = ts; oldestJid = j; }
      }
      if (oldestJid) outgoingCacheMap.delete(oldestJid);
    }
    outgoingCacheMap.set(jid, []);
  }
  const list = outgoingCacheMap.get(jid);
  list.push({ id, ts: Date.now() });
  if (list.length > OUTGOING_MAX_PER_CHAT) list.splice(0, list.length - OUTGOING_MAX_PER_CHAT);
}

// Deletable keys for a chat, oldest first: { remoteJid, fromMe: true, id }.
export function getOutgoingKeys(jid) {
  evictStaleOutgoing(jid);
  const list = outgoingCacheMap.get(jid) || [];
  return list.map(e => ({ remoteJid: jid, fromMe: true, id: e.id }));
}

export function dropOutgoing(jid, ids) {
  const set = new Set(ids);
  const list = outgoingCacheMap.get(jid);
  if (!list) return;
  outgoingCacheMap.set(jid, list.filter(e => !set.has(e.id)));
}

// Wrap a socket's send surfaces; call once per socket after creation.
export function attachOutgoingTracker(sock) {
  if (!sock || sock._nexoraOutgoingTracked) return sock;
  try {
    const origSend = sock.sendMessage.bind(sock);
    sock.sendMessage = async (jid, content, options) => {
      // Sticker reactions replace emoji reactions everywhere: any
      // { react: { text, key } } send (m.react, cosmetics, direct plugin
      // calls) becomes a saved .rstc sticker annotation, emoji fallback.
      if (content && typeof content === 'object' && content.react && !options?.nexoraEmojiReact) {
        try {
          const { reactWithStickerOrEmoji } = await import('./stickers.js');
          return await reactWithStickerOrEmoji(
            sock, jid, content.react.key, content.react.text,
            () => origSend(jid, content, options),
          );
        } catch (_) { /* fall through to the plain emoji reaction */ }
      }
      const res = await origSend(jid, content, options);
      try {
        const skip = content && typeof content === 'object' && (content.delete || content.react);
        if (!skip && res?.key?.id) recordOutgoing(res.key.remoteJid || jid, res.key.id);
      } catch (_) { /* tracking must never break a send */ }
      return res;
    };
    const origRelay = sock.relayMessage?.bind(sock);
    if (origRelay) {
      sock.relayMessage = async (jid, content, options) => {
        try {
          if (options?.messageId) recordOutgoing(jid, options.messageId);
        } catch (_) { /* tracking must never break a relay */ }
        return await origRelay(jid, content, options);
      };
    }
    sock._nexoraOutgoingTracked = true;
  } catch (err) {
    console.warn('[OUTGOING] tracker attach failed:', err.message || err);
  }
  return sock;
}

// --- whatsappInventory: groups + subscribed channels, cached per socket ---

const INVENTORY_CACHE_TTL_MS = 30_000;
const inventoryCacheBySocket = new WeakMap();
const CHANNEL_JID = /^[^\s]+@newsletter$/i;

function inventoryAsText(value) {
  if (typeof value === 'string') return value;
  if (typeof value?.text === 'string') return value.text;
  return '';
}

function channelName(record) {
  const thread = record?.thread_metadata || record?.threadMetadata || {};
  const metadata = record?.metadata || {};
  return inventoryAsText(record?.name)
    || inventoryAsText(record?.title)
    || inventoryAsText(thread.name)
    || inventoryAsText(thread.title)
    || inventoryAsText(metadata.name)
    || 'Unnamed channel';
}

function channelDescription(record) {
  const thread = record?.thread_metadata || record?.threadMetadata || {};
  const metadata = record?.metadata || {};
  return inventoryAsText(record?.description)
    || inventoryAsText(thread.description)
    || inventoryAsText(metadata.description)
    || '';
}

function collectChannels(response) {
  const found = new Map();
  const visited = new WeakSet();
  let visitedCount = 0;

  function addRecord(record, hintedJid) {
    if (!record || typeof record !== 'object') return;
    const jid = [
      hintedJid,
      record.jid,
      record.id,
      record.newsletter_id,
      record.newsletterJid,
      record.newsletter_jid,
    ].find((value) => typeof value === 'string' && CHANNEL_JID.test(value));
    if (!jid || found.has(jid)) return;
    found.set(jid, {
      jid,
      name: channelName(record).slice(0, 160),
      description: channelDescription(record).slice(0, 300),
    });
  }

  function visit(value, depth = 0) {
    if (!value || typeof value !== 'object' || depth > 12 || visitedCount > 20_000) return;
    if (visited.has(value)) return;
    visited.add(value);
    visitedCount++;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    addRecord(value);
    for (const [key, child] of Object.entries(value)) {
      if (CHANNEL_JID.test(key)) addRecord(child, key);
      visit(child, depth + 1);
    }
  }

  visit(response);
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function getWhatsAppInventory(sock, { refresh = false } = {}) {
  if (!sock || typeof sock !== 'object') throw new Error('WhatsApp session is unavailable.');
  const cached = inventoryCacheBySocket.get(sock);
  if (!refresh && cached && cached.expiresAt > Date.now()) return cached.value;

  const [groupsResult, channelsResult] = await Promise.allSettled([
    sock.groupFetchAllParticipating(),
    typeof sock.newsletterSubscribed === 'function'
      ? sock.newsletterSubscribed()
      : Promise.reject(new Error('Channel inventory is not supported by this WhatsApp connection.')),
  ]);

  const groups = groupsResult.status === 'fulfilled'
    ? Object.values(groupsResult.value || {}).map((group) => ({
      jid: group.id,
      name: String(group.subject || 'Unnamed group').slice(0, 160),
      description: String(group.desc || '').slice(0, 300),
      memberCount: Array.isArray(group.participants) ? group.participants.length : null,
    })).filter((group) => typeof group.jid === 'string' && group.jid.endsWith('@g.us'))
      .sort((a, b) => a.name.localeCompare(b.name))
    : [];
  const channels = channelsResult.status === 'fulfilled' ? collectChannels(channelsResult.value) : [];
  const value = {
    groups,
    channels,
    errors: {
      groups: groupsResult.status === 'rejected' ? String(groupsResult.reason?.message || groupsResult.reason) : null,
      channels: channelsResult.status === 'rejected' ? String(channelsResult.reason?.message || channelsResult.reason) : null,
    },
    fetchedAt: new Date().toISOString(),
  };
  inventoryCacheBySocket.set(sock, { value, expiresAt: Date.now() + INVENTORY_CACHE_TTL_MS });
  return value;
}

export function clearWhatsAppInventoryCache(sock) {
  if (sock && typeof sock === 'object') inventoryCacheBySocket.delete(sock);
}
