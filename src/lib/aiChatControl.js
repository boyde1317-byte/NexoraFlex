/** Disable passive AI replies and clear the active conversation for one chat. */
export function disableAiForChat({
  m,
  db,
  botScope = 'main',
  getActiveAiSession,
  clearAiSession,
  clearConversation,
} = {}) {
  const chatJid = m?.from;
  const senderJid = m?.sender;
  if (!chatJid || !senderJid) return false;

  const scope = String(botScope || 'main');
  const activeSession = getActiveAiSession(scope, chatJid);
  const fallbackConversationKey = m.isGroup
    ? `group:${chatJid}:user:${senderJid}`
    : `dm:${senderJid}`;

  if (activeSession?.conversationKey) clearConversation(activeSession.conversationKey);
  if (fallbackConversationKey !== activeSession?.conversationKey) {
    clearConversation(fallbackConversationKey);
  }
  clearAiSession(scope, chatJid);

  if (m.isGroup) db.setGroup(chatJid, { chatbot: false });
  else db.setUser(senderJid, { chatbot: false });

  return true;
}
