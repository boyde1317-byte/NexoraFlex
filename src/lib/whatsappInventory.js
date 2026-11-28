const CACHE_TTL_MS = 30_000;
const cacheBySocket = new WeakMap();
const CHANNEL_JID = /^[^\s]+@newsletter$/i;

function asText(value) {
  if (typeof value === 'string') return value;
  if (typeof value?.text === 'string') return value.text;
  return '';
}

function channelName(record) {
  const thread = record?.thread_metadata || record?.threadMetadata || {};
  const metadata = record?.metadata || {};
  return asText(record?.name)
    || asText(record?.title)
    || asText(thread.name)
    || asText(thread.title)
    || asText(metadata.name)
    || 'Unnamed channel';
}

function channelDescription(record) {
  const thread = record?.thread_metadata || record?.threadMetadata || {};
  const metadata = record?.metadata || {};
  return asText(record?.description)
    || asText(thread.description)
    || asText(metadata.description)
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
  const cached = cacheBySocket.get(sock);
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
  cacheBySocket.set(sock, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

export function clearWhatsAppInventoryCache(sock) {
  if (sock && typeof sock === 'object') cacheBySocket.delete(sock);
}

export default getWhatsAppInventory;
