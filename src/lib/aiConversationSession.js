/**
 * aiConversationSession.js — ongoing .ai conversation state.
 *
 * Sessions stay active until explicitly cleared or replaced and preserve the
 * starter identity for context. Group auto-replies still require a bot mention
 * or reply, regardless of who started the session.
 */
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

/** Start or replace the active AI owner for one chat. */
export function startAiSession({ botScope = 'main', chatJid, starterJid, conversationKey, participantMetadata } = {}) {
  if (!chatJid || !starterJid) return null;
  const now = Date.now();
  const session = {
    botScope: String(botScope || 'main'),
    chatJid: String(chatJid),
    starterJid: String(starterJid),
    conversationKey: conversationKey || null,
    participantMetadata: participantMetadata || null,
    startedAt: now,
    lastActivityAt: now,
  };
  sessions.set(sessionKey(botScope, chatJid), session);
  return { ...session };
}

/** Return the session for a chat until explicitly cleared or replaced. */
export function getActiveAiSession(botScope, chatJid) {
  const session = sessions.get(sessionKey(botScope, chatJid));
  return session ? { ...session } : null;
}

/** Return starter metadata for identity-aware conversation context. */
export function getAiSessionForSender(botScope, chatJid, senderJid) {
  const session = getActiveAiSession(botScope, chatJid);
  if (!session || !sameAiParticipant(
    [session.starterJid, session.participantMetadata],
    senderJid,
  )) return null;
  return session;
}

/** Record activity without expiring the chat or restricting participants. */
export function touchAiSession(botScope, chatJid) {
  const session = getActiveAiSession(botScope, chatJid);
  if (!session) return null;
  const updated = { ...session, lastActivityAt: Date.now() };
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
  startAiSession,
  getActiveAiSession,
  getAiSessionForSender,
  touchAiSession,
  clearAiSession,
  clearAiSessions,
  sameAiParticipant,
};
