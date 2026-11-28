/**
 * ai.js — Nexora AI chat (Groq).
 *
 * Improvements:
 *  - Handles `.ai reset` / `.ai clear` to clear conversation context
 *  - DownloadProgress feedback during Groq API call
 *  - Follow-up card with context info and action buttons
 */
import { aiTextGenerator, clearConversation, getConversationInfo } from '../../assets/aiTextGenerator.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { sendAIForwardedReply } from '../../lib/aiRichReply.js';
import { DownloadProgress } from '../../lib/progress.js';
import { getDisplayName } from '../../lib/displayName.js';
import { getWhatsAppInventory } from '../../lib/whatsappInventory.js';
import sharp from 'sharp';

function referencedMessageText(message) {
  if (!message) return '';
  const text = [message.text, message.caption, message.body]
    .map((value) => typeof value === 'string' ? value.trim() : '')
    .find(Boolean) || '';
  const attachment = message.mimetype
    ? `[Attached ${message.mimetype}${message.fileName ? `: ${message.fileName}` : ''}]`
    : '';
  return [text, attachment].filter(Boolean).join('\n');
}

function buildReferencedPrompt(m, prompt) {
  const quotedText = referencedMessageText(m.quoted);
  const mentioned = [
    ...(Array.isArray(m.mentionedJid) ? m.mentionedJid : []),
    ...(Array.isArray(m.msg?.contextInfo?.mentionedJid) ? m.msg.contextInfo.mentionedJid : []),
  ];
  const mentionedJids = [...new Set(mentioned)].filter(Boolean);
  const instruction = prompt || 'Look at the referenced message and tell me what you think.';
  const context = [];
  if (m.quoted) {
    const sentByMe = Boolean(m.quoted.fromBot || m.quoted.fromMe || m.quoted.key?.fromMe);
    const sender = m.quoted.sender || m.quoted.key?.participant || 'another participant';
    context.push(`Referenced message sender: ${sentByMe ? 'me (NEXORA)' : `another participant (${sender}), not me`}`);
  }
  if (quotedText) context.push(`Referenced/replied message:\n${quotedText}`);
  if (mentionedJids.length) context.push(`Tagged users in the message: ${mentionedJids.join(', ')}`);
  return context.length ? `${instruction}\n\n${context.join('\n\n')}` : instruction;
}

function asksForInventory(prompt) {
  const text = String(prompt || '').trim().toLowerCase();
  if (/^(?:all\s+)?(?:my\s+)?(?:groups?|channels?|chats?|newsletters|inventory)$/.test(text)) return true;
  return /\b(?:groups|channels|chats|newsletters)\b/.test(text)
    && /\b(?:all|list|show|which|what|every|inventory|enumerate|names?)\b/.test(text);
}

async function buildChatAwareness(m, sock, prompt) {
  const context = {
    chatType: m.isGroup ? 'WhatsApp group' : 'WhatsApp direct message',
    senderName: (await getDisplayName(sock, m.sender).catch(() => '')) || 'Unknown participant',
    timeUtc: new Date().toISOString(),
  };
  if (!m.isGroup) {
    if (await m.isOwner && asksForInventory(prompt)) {
      try {
        const inventory = await getWhatsAppInventory(sock);
        context.whatsappInventory = {
          scope: 'groups the current linked account participates in and channels it follows',
          groups: inventory.groups.map(({ name, jid, memberCount }) => ({ name, jid, memberCount })),
          followedChannels: inventory.channels.map(({ name, jid }) => ({ name, jid })),
          unavailable: Object.entries(inventory.errors).filter(([, error]) => error).map(([surface]) => surface),
        };
      } catch (error) {
        context.whatsappInventoryError = String(error?.message || error).slice(0, 240);
      }
    }
    return { conversationKey: `dm:${m.sender}`, awareness: context };
  }

  const metadata = await m.getGroupMetadata().catch(() => null);
  const participant = metadata?.participants?.find((item) =>
    item.id === m.sender || item.id?.split(':')[0] === m.sender?.split(':')[0]
  );
  context.groupName = String(metadata?.subject || 'Unknown group').slice(0, 160);
  context.memberCount = Number.isFinite(metadata?.participants?.length) ? metadata.participants.length : null;
  context.senderRole = participant ? (participant.admin ? 'admin' : 'member') : 'unknown';
  if (metadata?.desc) context.groupDescription = String(metadata.desc).slice(0, 500);
  if (typeof metadata?.announce === 'boolean') context.adminOnlyMessaging = metadata.announce;
  if (typeof metadata?.restrict === 'boolean') context.adminOnlyGroupInfo = metadata.restrict;
  return {
    conversationKey: `group:${m.from}:user:${m.sender}`,
    awareness: context,
  };
}

export default {
  name: 'ai',
  aliases: ['gpt', 'ask', 'chat'],
  category: 'ai',
  description: 'Chat with Nexora AI. Usage: .ai <message> | .ai reset',
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';

    if (!aiTextGenerator.isEnabled()) {
      return await m.reply.error(
        'AI is not configured. Set GROQ_API_KEY (free, console.groq.com) in .env to enable this command.'
      );
    }

    const stickerMessage = m.type === 'stickerMessage'
      ? m
      : m.quoted?.type === 'stickerMessage' ? m.quoted : null;
    const typedPrompt = args.join(' ').trim() || (stickerMessage
      ? 'React to this WhatsApp sticker like a friend in chat. Say what you genuinely notice, then add a short playful or funny reaction if it fits. Do not invent details.'
      : '');
    let stickerImage;
    if (stickerMessage) {
      try {
        stickerImage = await stickerMessage.download();
        if (!Buffer.isBuffer(stickerImage) || !stickerImage.length) throw new Error('empty sticker image');
        stickerImage = await sharp(stickerImage).jpeg({ quality: 88 }).toBuffer();
      } catch (_) {
        return await m.reply.error('I could not open that sticker image. It may have expired—try sending it again.');
      }
    }
    const prompt = buildReferencedPrompt(m, typedPrompt);
    const { conversationKey, awareness } = await buildChatAwareness(m, sock, typedPrompt);

    // ── Handle reset/clear subcommand ──────────────────────────────────
    const sub = args[0]?.toLowerCase();
    if (sub === 'reset' || sub === 'clear') {
      clearConversation(conversationKey);
      return await m.reply.success('🧹 Context wiped. Fresh start — ask me anything. ✦');
    }

    if (!typedPrompt && !m.quoted && !m.mentionedJid?.length && !m.msg?.contextInfo?.mentionedJid?.length) {
      return await m.reply.info(
        `Usage: \`${p}ai <message>\`\n\nExamples:\n• \`${p}ai explain quantum computing simply\`\n• \`${p}ai write a haiku about coffee\`\n• \`${p}ai debug this code\` (reply to a code block)\n\n\`${p}ai reset\` — wipe context and start fresh`,
        'NEXORA • AI Chat'
      );
    }

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start('Thinking');
      try {
        const reply = await aiTextGenerator.generateText(prompt, {
          senderJid: m.sender,
          conversationKey,
          awareness,
          imageBuffer: stickerImage,
          imageMimeType: 'image/jpeg',
        });
        await progress.done();

        // ── Single message: AI response + follow-up buttons in one card ──
        try {
          const buttonPrompt = typedPrompt || 'look at that';
          const shortPrompt = buttonPrompt.length > 80 ? buttonPrompt.slice(0, 77) + '…' : buttonPrompt;

          const info = getConversationInfo(conversationKey);
          const ctxNote = info.hasContext
            ? `\n💬 Context: ${info.turns} turn${info.turns !== 1 ? 's' : ''} active • I remember our conversation`
            : `\n💡 No context yet — I'll remember what we discuss`;
          const depthBadge = info.turns >= 10 ? '🧠 Deep Thinker' : info.turns >= 5 ? '💭 In Conversation' : '✨ Fresh Start';

          // ── Rich tier: Meta-AI native rendering of markdown/code/tables ──
          // (Moonson msping anatomy; latex disabled per device-audit verdict).
          const richSent = await sendAIForwardedReply(sock, m.from, m, {
            markdown: reply,
            tips:     [`${ctxNote.slice(2)} • ${depthBadge}`],
            suggest:  [`.ai ${shortPrompt}`, `.brainstorm ${shortPrompt}`, '.ai reset', '.menu'],
            footer:   'NEXORA • Groq ✦',
          });
          if (richSent) return;

          // ── Fallback: plain interactive card ──
          await mixedCard(sock, m.from, {
            text:   `${reply}\n\n---\n🤖 *What next?*${ctxNote}\n📊 ${depthBadge}`,
            footer: 'NEXORA • Groq ✦',
          }, [
            { kind: 'action', label: '🔁 Ask Again',      cmd: `${p}ai ${shortPrompt}` },
            { kind: 'copy',   label: '📋 Copy My Prompt',  value: prompt },
            { kind: 'action', label: '💡 Brainstorm',      cmd: `${p}brainstorm ${shortPrompt}` },
            { kind: 'action', label: '🧹 Clear Context',  cmd: `${p}ai reset` },
          ], { quoted: m });
        } catch (_) {}
      } catch (err) {
        await m.reply.error(`AI error: ${err.message}`);
        throw err;
      }
    });
  }
};
