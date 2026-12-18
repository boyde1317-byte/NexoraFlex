import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Sends a WhatsApp Status (Story) to contacts or groups.",
  onlyBotOwnerCan: "Only the bot owner can send status.",
  statusSenderPrefixStatus: "*Status Sender*\n\n• `{prefix}status text <message>` — Text status\n• `{prefix}status text <msg> @234...` — To specific contacts\n• `{prefix}status image <caption>` — Image status (reply to image)\n• `{prefix}status video <caption>` — Video status (reply to video)\n• `{prefix}status audio` — Audio status (reply to audio)\n\nFlags: —font <0-8> —bg <#hex> —color <#hex> —delay <ms>",
  provideTextStatusExample: "Provide text for the status. Example: `.status text Hello world!`",
  textStatusSentRecipients: `✅ *Text Status Sent*
Recipients: {contacts}`,
  replyImageMessageSend: "Reply to an image message to send as status.",
  imageStatusSentCaption: `✅ *Image Status Sent*
Caption: {cleanText}
Recipients: {contacts}`,
  replyVideoMessageSend: "Reply to a video message to send as status.",
  videoStatusSentCaption: `✅ *Video Status Sent*
Caption: {cleanText}
Recipients: {contacts}`,
  replyAudioMessageSend: "Reply to an audio message to send as status.",
  audioStatusSentRecipients: `✅ *Audio Status Sent*
Recipients: {contacts}`,
  unknownTypeSubcommandUse: "Unknown type: `{subcommand}`. Use: text, image, video, or audio.",
  failedSendStatusError: "Failed to send status: {error}",
};

export default {
  name: 'status',
  aliases: ['story', 'sendstatus', 'broadcaststatus'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 10000,

  execute: async ({ sock, m, args, prefix, isOwner }) => {
    const p = prefix || '.';

    if (!isOwner) {
      return await m.reply.error(TEXT.onlyBotOwnerCan);
    }

    const subcommand = (args[0] || '').toLowerCase();
    const restArgs = args.slice(1);
    const rawText = restArgs.join(' ');

    // Parse optional flags
    const fontMatch = rawText.match(/—font\s+(\d+)/);
    const bgMatch = rawText.match(/—bg\s+(#[0-9a-fA-F]{3,8})/);
    const colorMatch = rawText.match(/—color\s+(#[0-9a-fA-F]{3,8})/);
    const delayMatch = rawText.match(/—delay\s+(\d+)/);

    // Extract JID mentions (numbers starting with @)
    const jids = [];
    let match;
    const jidPattern = /@(\d{6,})/g;
    while ((match = jidPattern.exec(rawText)) !== null) {
      jids.push(`${match[1]}@s.whatsapp.net`);
    }
    const groupJidPattern = /@([\d-]+@g\.us)/g;
    while ((match = groupJidPattern.exec(rawText)) !== null) {
      jids.push(match[1]);
    }

    // Clean text of flags and JID mentions
    let cleanText = rawText
      .replace(/—font\s+\d+/g, '')
      .replace(/—bg\s+#[0-9a-fA-F]{3,8}/g, '')
      .replace(/—color\s+#[0-9a-fA-F]{3,8}/g, '')
      .replace(/—delay\s+\d+/g, '')
      .replace(/@\d{6,}/g, '')
      .replace(/@[\d-]+@g\.us/g, '')
      .trim();

    if (!subcommand) {
      return await m.reply.error(
        fill(TEXT.statusSenderPrefixStatus, { prefix: p })
      );
    }

    const options = {};
    if (fontMatch) options.font = parseInt(fontMatch[1]);
    if (bgMatch) options.backgroundColor = bgMatch[1];
    if (colorMatch) options.textColor = colorMatch[1];
    if (delayMatch) options.delayMs = parseInt(delayMatch[1]);

    await withReactionStatus(m, async () => {
      try {
        let content;

        if (subcommand === 'text') {
          if (!cleanText) {
            return await m.reply.error(TEXT.provideTextStatusExample);
          }
          content = { text: cleanText, ...options };
          await sock.sendStatusMention(content, jids, options);
          await m.reply.success(
            fill(TEXT.textStatusSentRecipients, { contacts: jids.length > 0 ? jids.length + ' specific' : 'all contacts' })
          );
        } else if (subcommand === 'image' || subcommand === 'photo') {
          const quoted = m.quoted;
          if (!quoted || (!quoted.imageMessage && !quoted.message?.imageMessage)) {
            return await m.reply.error(TEXT.replyImageMessageSend);
          }
          const buffer = await quoted.download();
          content = { image: buffer, caption: cleanText || undefined };
          await sock.sendStatusMention(content, jids, options);
          await m.reply.success(
            fill(TEXT.imageStatusSentCaption, { cleanText: cleanText || 'None', contacts: jids.length > 0 ? jids.length + ' specific' : 'all contacts' })
          );
        } else if (subcommand === 'video') {
          const quoted = m.quoted;
          if (!quoted || (!quoted.videoMessage && !quoted.message?.videoMessage)) {
            return await m.reply.error(TEXT.replyVideoMessageSend);
          }
          const buffer = await quoted.download();
          content = { video: buffer, caption: cleanText || undefined };
          await sock.sendStatusMention(content, jids, options);
          await m.reply.success(
            fill(TEXT.videoStatusSentCaption, { cleanText: cleanText || 'None', contacts: jids.length > 0 ? jids.length + ' specific' : 'all contacts' })
          );
        } else if (subcommand === 'audio' || subcommand === 'voice') {
          const quoted = m.quoted;
          if (!quoted || (!quoted.audioMessage && !quoted.message?.audioMessage)) {
            return await m.reply.error(TEXT.replyAudioMessageSend);
          }
          const buffer = await quoted.download();
          content = { audio: buffer, ptt: true };
          await sock.sendStatusMention(content, jids, options);
          await m.reply.success(
            fill(TEXT.audioStatusSentRecipients, { contacts: jids.length > 0 ? jids.length + ' specific' : 'all contacts' })
          );
        } else {
          return await m.reply.error(
            fill(TEXT.unknownTypeSubcommandUse, { subcommand: subcommand })
          );
        }
      } catch (err) {
        await m.reply.error(fill(TEXT.failedSendStatusError, { error: err.message }));
      }
    });
  }
};
