/**
 * aiConversationSession.js — short-lived .ai conversation ownership.
 *
 * A session is deliberately separate from the AI history. The session decides
 * who may speak to the assistant without repeating `.ai`; the history key is
 * kept stable by the .ai command so a later `.ai <query>` can continue after
 * the session sleeps.
 */

export const AI_SESSION_TTL_MS = 30_000;

const sessions = new Map();

function comparableJid(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/:\d+(?=@|$)/, '');
}

function phonePart(value) {
  return comparableJid(value).split('@')[0].replace(/\D/g, '');
}

function identityCandidates(value) {
  if (Array.isArray(value)) return value.flatMap(identityCandidates);
  if (!value || typeof value !== 'object') return [value];
  return [value.id, value.jid, value.phoneNumber, value.lid, value.phone_number]
    .filter(Boolean);
}

export function sameAiParticipant(left, right) {
  return identityCandidates(left).some((leftCandidate) => identityCandidates(right).some((rightCandidate) => {
    const a = comparableJid(leftCandidate);
    const b = comparableJid(rightCandidate);
    if (!a || !b) return false;
    if (a === b) return true;
    const an = phonePart(a);
    const bn = phonePart(b);
    return Boolean(an && bn && an === bn);
  }));
}

function sessionKey(botScope, chatJid) {
  return `${String(botScope || 'main')}:${String(chatJid || '')}`;
}

function removeExpired(now = Date.now()) {
  for (const [key, session] of sessions) {
    if (!session || session.expiresAt <= now) sessions.delete(key);
  }
}

/** Start or replace the active AI owner for one chat. */
export function startAiSession({ botScope = 'main', chatJid, starterJid, conversationKey, participantMetadata } = {}) {
  if (!chatJid || !starterJid) return null;
  const now = Date.now();
  removeExpired(now);
  const session = {
    botScope: String(botScope || 'main'),
    chatJid: String(chatJid),
    starterJid: String(starterJid),
    conversationKey: conversationKey || null,
    participantMetadata: participantMetadata || null,
    startedAt: now,
    lastActivityAt: now,
    expiresAt: now + AI_SESSION_TTL_MS,
  };
  sessions.set(sessionKey(botScope, chatJid), session);
  return { ...session };
}

/** Return the active session for a chat, or null after 30 seconds idle. */
export function getActiveAiSession(botScope, chatJid) {
  const key = sessionKey(botScope, chatJid);
  const session = sessions.get(key);
  if (!session || session.expiresAt <= Date.now()) {
    sessions.delete(key);
    return null;
  }
  return { ...session };
}

/** Return the session only when the current sender is its owner. */
export function getAiSessionForSender(botScope, chatJid, senderJid) {
  const session = getActiveAiSession(botScope, chatJid);
  if (!session || !sameAiParticipant(
    [session.starterJid, session.participantMetadata],
    senderJid,
  )) return null;
  return session;
}

/** Refresh inactivity expiry after accepting a starter message. */
export function touchAiSession(botScope, chatJid, senderJid) {
  const session = getAiSessionForSender(botScope, chatJid, senderJid);
  if (!session) return null;
  const now = Date.now();
  const updated = {
    ...session,
    lastActivityAt: now,
    expiresAt: now + AI_SESSION_TTL_MS,
  };
  sessions.set(sessionKey(botScope, chatJid), updated);
  return { ...updated };
}

export function clearAiSession(botScope, chatJid) {
  sessions.delete(sessionKey(botScope, chatJid));
}

export function clearAiSessions() {
  sessions.clear();
}

export default {
  AI_SESSION_TTL_MS,
  startAiSession,
  getActiveAiSession,
  getAiSessionForSender,
  touchAiSession,
  clearAiSession,
  clearAiSessions,
  sameAiParticipant,
};
