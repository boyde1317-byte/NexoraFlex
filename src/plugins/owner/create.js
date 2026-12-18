import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Creates a new WhatsApp group with optional picture and description.",
  onlyBotOwnerCan: "Only the bot owner can create groups.",
  usagePrefixCreateGroup: "Usage: `{prefix}create Group Name`\nWith description: `{prefix}create Group Name | Description`\nWith picture: `{prefix}create Group Name | Desc —img <URL>`\nWith picture (reply): `{prefix}create Group Name | Desc —img reply`\nWith participants: `{prefix}create Group Name @234... @233...`",
  provideValidNonEmpty: "Please provide a valid non-empty group name.",
  replyImageMessageUse: "Reply to an image message to use it as group picture.",
  failedDownloadRepliedImage: "Failed to download replied image: {error}",
  httpStatus: "HTTP {status}",
  failedDownloadImageFrom: "Failed to download image from URL: {error}",
  invalidImageSourceUse: "Invalid image source. Use `—img <URL>` or `—img reply`.",
  creatingGroup: "⏳ _Creating group..._",
  failedCreateGroupErr: "Failed to create group: {err}",
  notSet: "❌ Not set",
  set: "✅ Set",
  failedGroupCreatedWithout: "⚠️ Failed (group created without picture)",
  name: `• *Name:* {name}
`,
  jidGroupJid: "• *JID:* `{groupJid}`\n",
  participantsParticipantJids: `• *Participants:* {participantJids}
`,
  description2: `• *Description:* {description}
`,
  pictureStatus: `• *Picture:* {pictureStatus}
`,
  inviteLinkInviteLink: `• *Invite Link:* {inviteLink}
`,
  usePrefixSetnamePrefix: "\n_Use `{prefix}setname`, `{prefix}setdesc`, or `{prefix}setgcpp` to update the group._",
  inviteLink: "🔗 Invite Link",
  copyJid: "📋 Copy JID",
  groupInfo: "📋 Group Info",
};

export default {
  name: 'create',
  aliases: ['newgroup', 'creategroup', 'gc'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 8000,

  execute: async ({ sock, m, args, prefix, isOwner }) => {
    const p = prefix || '.';

    if (!isOwner) {
      return await m.reply.error(TEXT.onlyBotOwnerCan);
    }

    const remainingArgs = args.join(' ');
    if (!remainingArgs) {
      return await m.reply.error(
        fill(TEXT.usagePrefixCreateGroup, { prefix: p })
      );
    }

    // Parse —img flag
    let pictureSource = null;
    let argsWithoutImg = remainingArgs;
    const imgMatch = remainingArgs.match(/(?:—img|--img)\s+(\S+)/);
    if (imgMatch) {
      pictureSource = imgMatch[1];
      argsWithoutImg = remainingArgs.replace(/(?:—img|--img)\s+\S+/, '').trim();
    }

    // Also use replied image if no —img flag but replying to an image
    if (!pictureSource && m.quoted?.imageMessage) {
      pictureSource = 'reply';
    }

    // Extract participant JIDs from mentions or @number patterns
    const participantJids = [];
    // From mentioned JIDs
    if (m.mentionedJid && m.mentionedJid.length > 0) {
      participantJids.push(...m.mentionedJid);
    }
    // From @number patterns in text
    const numberMatches = argsWithoutImg.match(/@(\d{6,})/g);
    if (numberMatches) {
      for (const match of numberMatches) {
        const number = match.replace('@', '');
        const jid = `${number}@s.whatsapp.net`;
        if (!participantJids.includes(jid)) {
          participantJids.push(jid);
        }
      }
    }
    // Remove the @number patterns from the name/description text
    argsWithoutImg = argsWithoutImg.replace(/@(\d{6,})/g, '').trim();

    // Parse name | description
    const parts = argsWithoutImg.split('|').map(s => s.trim());
    const name = parts[0];
    const description = parts[1] || null;

    if (!name) {
      return await m.reply.error(TEXT.provideValidNonEmpty);
    }

    // Resolve picture source
    let pictureBuffer = null;
    if (pictureSource) {
      if (pictureSource.toLowerCase() === 'reply') {
        const quoted = m.quoted;
        if (!quoted) {
          return await m.reply.error(TEXT.replyImageMessageUse);
        }
        try {
          pictureBuffer = await quoted.download();
        } catch (err) {
          return await m.reply.error(fill(TEXT.failedDownloadRepliedImage, { error: err.message }));
        }
      } else if (pictureSource.startsWith('http://') || pictureSource.startsWith('https://')) {
        try {
          const res = await fetch(pictureSource);
          if (!res.ok) throw new Error(fill(TEXT.httpStatus, { status: res.status }));
          pictureBuffer = Buffer.from(await res.arrayBuffer());
        } catch (err) {
          return await m.reply.error(fill(TEXT.failedDownloadImageFrom, { error: err.message }));
        }
      } else {
        return await m.reply.error(TEXT.invalidImageSourceUse);
      }
    }

    await m.reply(TEXT.creatingGroup);

    // Create the group
    let metadata;
    try {
      metadata = await sock.groupCreate(name, participantJids);
    } catch (err) {
      return await m.reply.error(fill(TEXT.failedCreateGroupErr, { err: err.message || err }));
    }

    const groupJid = metadata.id;

    // Set description if provided
    if (description) {
      try {
        await sock.groupUpdateDescription(groupJid, description);
      } catch (err) {
        console.warn('[create] Failed to set description:', err.message);
      }
    }

    // Set picture if provided
    let pictureStatus = TEXT.notSet;
    if (pictureBuffer) {
      try {
        await sock.groupUpdatePicture(groupJid, pictureBuffer);
        pictureStatus = TEXT.set;
      } catch (err) {
        console.warn('[create] Failed to set picture:', err.message);
        pictureStatus = TEXT.failedGroupCreatedWithout;
      }
    }

    // Get invite code
    let inviteLink = null;
    try {
      const code = await sock.groupInviteCode(groupJid);
      if (code) inviteLink = `https://chat.whatsapp.com/${code}`;
    } catch (err) {
      console.warn('[create] Failed to get invite code:', err.message);
    }

    let successMsg = `✅ *Group Created Successfully!*\n\n`;
    successMsg += fill(TEXT.name, { name: name });
    successMsg += fill(TEXT.jidGroupJid, { groupJid: groupJid });
    successMsg += fill(TEXT.participantsParticipantJids, { participantJids: metadata.size || participantJids.length + 1 });
    if (description) successMsg += fill(TEXT.description2, { description: description });
    successMsg += fill(TEXT.pictureStatus, { pictureStatus: pictureStatus });
    if (inviteLink) successMsg += fill(TEXT.inviteLinkInviteLink, { inviteLink: inviteLink });
    successMsg += fill(TEXT.usePrefixSetnamePrefix, { prefix: p });

    try {
      await mixedCard(sock, m.from, { text: successMsg }, [
        { kind: 'url',    label: TEXT.inviteLink, url: inviteLink || '' },
        { kind: 'copy',   label: TEXT.copyJid,    value: groupJid },
        { kind: 'action', label: TEXT.groupInfo,  cmd: `${p}groupinfo` },
      ], { quoted: m });
    } catch (_) {
      await m.reply(successMsg, { contextInfo: buildEnrichedContextInfo() });
    }
  }
};
