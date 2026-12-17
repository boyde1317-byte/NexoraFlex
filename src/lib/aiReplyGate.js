import { sameAiParticipant } from './aiConversationSession.js';

function collectContextInfos(value, contexts = [], seen = new WeakSet(), depth = 0) {
  if (!value || typeof value !== 'object' || depth > 8 || seen.has(value)) return contexts;
  if (Buffer.isBuffer(value) || ArrayBuffer.isView(value)) return contexts;
  seen.add(value);

  if (value.contextInfo && typeof value.contextInfo === 'object') {
    contexts.push(value.contextInfo);
  }

  for (const child of Object.values(value)) {
    collectContextInfos(child, contexts, seen, depth + 1);
  }
  return contexts;
}

/** True when the incoming group message mentions or replies to this bot. */
export function isAddressedToBot({ rawMessage, message, botJid, text, botName = 'Nexora' } = {}) {
  if (!botJid) return false;

  const contexts = [
    ...collectContextInfos(rawMessage?.message),
    ...collectContextInfos(message?.msg),
    ...collectContextInfos(message?.message),
  ];
  const mentions = [
    ...(Array.isArray(message?.mentionedJid) ? message.mentionedJid : []),
    ...contexts.flatMap((context) => Array.isArray(context.mentionedJid) ? context.mentionedJid : []),
  ];

  if (mentions.some((jid) => sameAiParticipant(jid, botJid))) return true;

  // Some people address the bot by name instead of using WhatsApp's mention
  // picker. Treat only a leading name as an explicit address, not any message
  // that happens to mention Nexora in passing.
  const escapedName = String(botName || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (escapedName && new RegExp(`^\\s*(?:(?:hey|hi|yo)\\s+)?@?${escapedName}(?=$|[\\s,:.!?])`, 'i').test(String(text || ''))) {
    return true;
  }

  const quote = message?.quoted;
  if (quote?.fromMe === true || quote?.key?.fromMe === true) return true;

  const quotedSenders = [
    quote?.sender,
    quote?.participant,
    quote?.key?.participant,
  ].filter(Boolean);
  if (quotedSenders.some((jid) => sameAiParticipant(jid, botJid))) return true;

  return contexts.some((context) => (
    context.quotedMessage
    && context.participant
    && sameAiParticipant(context.participant, botJid)
  ));
}

/** Group auto-replies are allowed only when the message explicitly addresses the bot. */
export function canAutoReplyInGroup({ addressedToBot } = {}) {
  return Boolean(addressedToBot);
}
