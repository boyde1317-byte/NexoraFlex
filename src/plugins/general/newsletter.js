import newsletterManager from '../../newsletter/newsletterManager.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { channelInviteCaption, getChannelContext } from '../../lib/channelPromo.js';
import {
  readAudioSticker,
  downloadStickerAudio,
  downloadStickerBuffer,
  extractEmbeddedOgg,
  probeMedia,
  sendSoundStickerParts,
} from '../../lib/soundSticker.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Full WhatsApp Channel/Newsletter Manager — create, follow, info, and more.',
  unsupported: 'The active socket layer does not support native newsletter operations.',
  ownerOnlyAction: 'Only the bot owner can {action}.',
  usageCreate: 'Usage: `{prefix}channel create Channel Name | Description`\nWith picture: `{prefix}channel create Channel Name | Description —img <URL>`\nOr reply to an image: `{prefix}channel create Channel Name | Description —img reply`',
  noDescription: 'No description provided.',
  emptyName: 'Please provide a valid non-empty channel name.',
  replyImageForPicture: 'Reply to an image message with `—img reply` to use it as channel picture.',
  downloadRepliedAction: 'Downloading the replied image',
  downloadUrlAction: 'Downloading the image from the URL',
  downloadImageAction: 'Downloading the image',
  invalidImageSource: 'Invalid image source. Use `—img <URL>` or `—img reply`.',
  invalidImageSourceShort: 'Invalid image source.',
  created: '*{name}* is live 🎉\n\n• Invite: `{invite}`\n• Picture: {picture}\n\n_Subscribe:_ `{prefix}channel follow {id}`',
  usageInfo: 'Usage: `{prefix}channel info <Channel Link or JID>`',
  resolveFailed: 'Failed to resolve the channel. Check the link or JID and try again.',
  resolveFailedShort: 'Failed to resolve channel.',
  unknown: 'Unknown',
  yes: 'Yes',
  no: 'No',
  none: 'None',
  notVerified: 'Not verified',
  channelWord: 'CHANNEL',
  info: '• *Name:* {name}\n• *JID:* `{jid}`\n• *Subscribers:* {subscribers}\n{creation}• *Muted:* {muted}\n• *Description:* _{description}_\n• *Verification:* {verification}\n',
  infoCreation: '• *Creation:* {date}\n',
  infoTitle: '📢 {name}',
  noProfilePicture: 'I could not find a profile picture for this channel.',
  ppCaption: '📢 *{botName}*\n*Channel Profile Picture*\n{name}',
  replySoundSticker: 'Reply to a sound sticker with `{prefix}channel saudio`.',
  notSoundSticker: 'The replied-to message is not a sound sticker.',
  stickerDownloadFailed: 'I could not download the sticker image. It may have expired.',
  soundRetrieveFailed: 'I could not retrieve the sound from that sticker. It may have expired.',
  audioUnreadable: 'The sticker audio could not be read.',
  saudioPosted: '{botName}: sound sticker posted to your channel.',
  usageFollow: 'Usage: `{prefix}channel follow <Channel Link or JID>`',
  following: 'Now following {name} ✅',
  theChannel: 'the channel',
  usageUnfollow: 'Usage: `{prefix}channel unfollow <Channel Link or JID>`',
  unfollowed: 'Unfollowed the channel.',
  usageMute: 'Usage: `{prefix}channel mute <Channel Link or JID>`',
  muted: 'Channel muted. 🔇',
  usageUnmute: 'Usage: `{prefix}channel unmute <Channel Link or JID>`',
  unmuted: 'Channel unmuted. 🔔',
  usagePicture: 'Usage: `{prefix}channel picture <Link|JID> —img <URL|reply>`',
  provideImage: 'Please provide an image. Use `—img <URL>` or reply to an image with `—img reply`.',
  pictureUpdated: 'Channel picture updated. 🖼️',
  usageName: 'Usage: `{prefix}channel name <Link|JID> <New Name>`',
  renamed: 'Channel renamed to *{name}*.',
  usageDesc: 'Usage: `{prefix}channel desc <Link|JID> <New Description>`',
  descriptionUpdated: 'Channel description updated.',
  usageDelete: 'Usage: `{prefix}channel delete <Link|JID>`',
  deleted: 'Channel deleted.',
  noSubscribed: 'No subscribed channels yet.',
  channelsTitle: 'CHANNELS',
  subscribedTitle: '📋 SUBSCRIBED CHANNELS ({count})',
  listFooter: '{prefix}channel info <Link|JID> for details',
  usageSubscribers: 'Usage: `{prefix}channel subscribers <Link|JID>`',
  subscribers: '👥 *{count}* subscribers',
  subscribersTitle: 'SUBSCRIBERS',
  operationAction: 'Operation',
  help: '📢 *WHATSAPP CHANNEL MANAGER*\n\n*Creation & Setup:*\n• `{prefix}channel create Name | Desc` — Create channel\n• `{prefix}channel create Name | Desc —img <URL>` — Create with picture\n• `{prefix}channel create Name | Desc —img reply` — Create with replied image\n\n*Following & Info:*\n• `{prefix}channel follow <Link|JID>` — Subscribe (accepts channel links!)\n• `{prefix}channel unfollow <Link|JID>` — Unsubscribe\n• `{prefix}channel info <Link|JID>` — View channel info\n• `{prefix}channel pp [Link|JID]` — Get channel picture (defaults to your channel)\n• `{prefix}channel saudio` — Reply to a sound sticker to post it to your channel (owner only)\n• `{prefix}channel list` — List subscribed channels\n• `{prefix}channel subscribers <Link|JID>` — Get subscriber count\n\n*Channel Management:*\n• `{prefix}channel name <Link|JID> <New Name>` — Update name\n• `{prefix}channel desc <Link|JID> <New Desc>` — Update description\n• `{prefix}channel picture <Link|JID> —img <URL|reply>` — Update picture\n• `{prefix}channel mute <Link|JID>` — Mute channel\n• `{prefix}channel unmute <Link|JID>` — Unmute channel\n• `{prefix}channel delete <Link|JID>` — Delete channel\n\n💡 _Channel links and JIDs are both accepted everywhere._',
  helpTitle: '📢 CHANNEL MANAGER',
  actions: {
    create: 'create channels', post: 'post to the channel',
    updatePicture: 'update channel picture', updateName: 'update channel name',
    updateDescription: 'update channel description', delete: 'delete channels',
  },
  labels: { channel: 'Channel', id: 'ID', subs: 'Subs' },
};

const DEFAULT_CHANNEL_JID = '120363406397452589@newsletter';

export default {
  name: 'channel',
  aliases: ['newsletter', 'ch'],
  category: 'general',
  description: TEXT.description,
  cooldown: 4000,

  execute: async ({ sock, m, args, prefix, isOwner }) => {
    const action = args[0]?.toLowerCase();
    const p = prefix || '.';

    if (!action) {
      await m.react('⏳');
      try {
        const cctx = getChannelContext();
        await newsletterManager.sendNewsletterInvite(sock, m.from, {
          newsletterJid: cctx.jid,
          name: cctx.name,
          caption: channelInviteCaption(brand.name),
          forwardingEnabled: true,
        }, { quoted: m });
      } catch (err) {
        console.error('Failed to send newsletter invite:', err);
        await _sendHelp(m, p);
      }
      return;
    }

    if (typeof sock.newsletterCreate !== 'function') {
      return await m.reply.error(TEXT.unsupported);
    }

    try {
      switch (action) {
        case 'create': {
          if (!isOwner) return await m.reply.error(fill(TEXT.ownerOnlyAction, { action: TEXT.actions.create }));

          const remainingArgs = args.slice(1).join(' ');
          if (!remainingArgs) {
            return await m.reply.error(fill(TEXT.usageCreate, { prefix: p }));
          }

          let pictureSource = null;
          let argsWithoutImg = remainingArgs;
          const imgMatch = remainingArgs.match(/—img\s+(\S+)/);
          if (imgMatch) {
            pictureSource = imgMatch[1];
            argsWithoutImg = remainingArgs.replace(/—img\s+\S+/, '').trim();
          }

          if (!pictureSource) {
            const imgMatch2 = remainingArgs.match(/--img\s+(\S+)/);
            if (imgMatch2) {
              pictureSource = imgMatch2[1];
              argsWithoutImg = remainingArgs.replace(/--img\s+\S+/, '').trim();
            }
          }

          const parts = argsWithoutImg.split('|').map(s => s.trim());
          const name = parts[0];
          const description = parts[1] || TEXT.noDescription;

          if (!name) {
            return await m.reply.error(TEXT.emptyName);
          }

          let pictureBuffer = null;
          if (pictureSource) {
            if (pictureSource.toLowerCase() === 'reply') {
              const quoted = m.quoted || m.msg?.contextInfo?.quotedMsg;
              if (!quoted) {
                return await m.reply.error(TEXT.replyImageForPicture);
              }
              try {
                const buffer = await quoted.download();
                pictureBuffer = buffer;
              } catch (err) {
                return await m.reply.error(fill(strings.common.failedAction, { action: TEXT.downloadRepliedAction, error: err.message }));
              }
            } else if (pictureSource.startsWith('http://') || pictureSource.startsWith('https://')) {
              try {
                const res = await fetch(pictureSource);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                pictureBuffer = Buffer.from(await res.arrayBuffer());
              } catch (err) {
                return await m.reply.error(fill(strings.common.failedAction, { action: TEXT.downloadUrlAction, error: err.message }));
              }
            } else {
              return await m.reply.error(TEXT.invalidImageSource);
            }
          }

          await m.react('⏳');

          const createOptions = pictureBuffer ? { picture: pictureBuffer } : {};
          const metadata = await sock.newsletterCreate(name, description, createOptions);

          await m.react('✅');
          const pic = metadata.picture?.directPath ? '✅' : (pictureBuffer ? '⏳' : '❌');
          try {
            const { db } = await import('../../database/db.js');
            db.setSettings({ channelId: metadata.id, channelName: metadata.name, channelPillOff: false });
          } catch (_) {}
          await m.reply.success(fill(TEXT.created, { name: metadata.name, invite: metadata.invite || '—', picture: pic, prefix: p, id: metadata.id }));
          break;
        }

        case 'info': {
          const targetKey = args[1];
          if (!targetKey) {
            return await m.reply.error(fill(TEXT.usageInfo, { prefix: p }));
          }

          await m.react('⏳');
          const resolved = await _resolveChannel(sock, targetKey);

          if (!resolved) {
            return await m.reply.error(TEXT.resolveFailed);
          }

          const info = resolved.metadata;
          const creation = info.creation_time || info.thread_metadata?.creation_time
            ? fill(TEXT.infoCreation, { date: new Date((info.creation_time || parseInt(info.thread_metadata.creation_time, 10)) * 1000).toLocaleString() })
            : '';
          const infoMsg = fill(TEXT.info, {
            name: info.name || info.thread_metadata?.name?.text || TEXT.unknown,
            jid: info.id,
            subscribers: info.subscribers || info.thread_metadata?.subscribers_count || 0,
            creation,
            muted: info.mute_state || info.viewer_metadata?.mute ? TEXT.yes : TEXT.no,
            description: info.description || info.thread_metadata?.description?.text || TEXT.none,
            verification: info.verification || info.thread_metadata?.verification || TEXT.notVerified,
          });
          await m.reply.info(infoMsg.trim(), fill(TEXT.infoTitle, { name: info.name || info.thread_metadata?.name?.text || TEXT.channelWord }));
          break;
        }

        case 'pp': {
          const targetKey = args[1] || DEFAULT_CHANNEL_JID;

          await m.react('⏳');
          const resolved = await _resolveChannel(sock, targetKey);
          if (!resolved) return await m.reply.error(TEXT.resolveFailed);

          const data = resolved.metadata || {};
          const meta = data.thread_metadata || data;
          const directPath = meta.preview?.direct_path;
          if (!directPath) return await m.reply(TEXT.noProfilePicture);

          const imageUrl = new URL(directPath, 'https://mmg.whatsapp.net').toString();
          const name = meta.name?.text || data.name || resolved.jid;
          await sock.sendMessage(m.from, {
            image: { url: imageUrl },
            caption: fill(TEXT.ppCaption, { botName: brand.display?.name || brand.name, name }),
          }, { quoted: m });
          await m.react('✅');
          break;
        }

        case 'saudio':
        case 'soundsticker': {
          if (!isOwner) return await m.reply.error(fill(TEXT.ownerOnlyAction, { action: TEXT.actions.post }));
          const quoted = m.quoted;
          if (!quoted?.message) return await m.reply.error(fill(TEXT.replySoundSticker, { prefix: p }));

          const parts = readAudioSticker(quoted.message);
          if (!parts?.sticker) return await m.reply.error(TEXT.notSoundSticker);

          await m.react('⏳');
          const key = quoted.key || {};
          const [webp, separateAudio] = await Promise.all([
            downloadStickerBuffer(parts.sticker, key).catch(() => null),
            parts.audio ? downloadStickerAudio(parts.audio, key).catch(() => null) : Promise.resolve(null),
          ]);
          if (!webp) return await m.reply.error(TEXT.stickerDownloadFailed);

          const audio = separateAudio || extractEmbeddedOgg(webp);
          if (!audio) return await m.reply.error(TEXT.soundRetrieveFailed);

          const probe = await probeMedia(audio);
          if (!probe.ok || !probe.hasAudio) {
            return await m.reply.error(probe.reason || TEXT.audioUnreadable);
          }

          const result = await sendSoundStickerParts(sock, DEFAULT_CHANNEL_JID, {
            webp,
            audio,
            seconds: Number(parts.audio?.seconds) || probe.seconds,
            isAnimated: !!parts.sticker.isAnimated,
          });
          if (!result.ok) return await m.reply.error(result.reason);

          await m.react('✅');
          await m.reply.success(fill(TEXT.saudioPosted, { botName: brand.name }));
          break;
        }

        case 'follow':
        case 'subscribe': {
          const targetKey = args[1];
          if (!targetKey) {
            return await m.reply.error(fill(TEXT.usageFollow, { prefix: p }));
          }

          await m.react('⏳');
          const resolved = await _resolveChannel(sock, targetKey);

          if (!resolved) {
            return await m.reply.error(TEXT.resolveFailed);
          }

          await sock.newsletterFollow(resolved.jid);
          await m.reply.success(fill(TEXT.following, { name: resolved.metadata?.name ? `*${resolved.metadata.name}*` : TEXT.theChannel }));
          break;
        }

        case 'unfollow':
        case 'unsubscribe': {
          const targetKey = args[1];
          if (!targetKey) {
            return await m.reply.error(fill(TEXT.usageUnfollow, { prefix: p }));
          }

          await m.react('⏳');
          const resolved = await _resolveChannel(sock, targetKey);

          if (!resolved) {
            return await m.reply.error(TEXT.resolveFailed);
          }

          await sock.newsletterUnfollow(resolved.jid);
          await m.reply.success(TEXT.unfollowed);
          break;
        }

        case 'mute': {
          const targetKey = args[1];
          if (!targetKey) return await m.reply.error(fill(TEXT.usageMute, { prefix: p }));
          await m.react('⏳');
          const resolved = await _resolveChannel(sock, targetKey);
          if (!resolved) return await m.reply.error(TEXT.resolveFailedShort);
          await sock.newsletterMute(resolved.jid);
          await m.reply.success(TEXT.muted);
          break;
        }

        case 'unmute': {
          const targetKey = args[1];
          if (!targetKey) return await m.reply.error(fill(TEXT.usageUnmute, { prefix: p }));
          await m.react('⏳');
          const resolved = await _resolveChannel(sock, targetKey);
          if (!resolved) return await m.reply.error(TEXT.resolveFailedShort);
          await sock.newsletterUnmute(resolved.jid);
          await m.reply.success(TEXT.unmuted);
          break;
        }

        case 'picture':
        case 'pic': {
          if (!isOwner) return await m.reply.error(fill(TEXT.ownerOnlyAction, { action: TEXT.actions.updatePicture }));
          const targetKey = args[1];
          if (!targetKey) return await m.reply.error(fill(TEXT.usagePicture, { prefix: p }));

          let pictureSource = null;
          const allArgs = args.slice(2).join(' ');
          const imgMatch = allArgs.match(/(?:—img|--img)\s+(\S+)/);
          if (imgMatch) pictureSource = imgMatch[1];

          if (!pictureSource && m.quoted?.imageMessage) {
            pictureSource = 'reply';
          }

          if (!pictureSource) {
            return await m.reply.error(TEXT.provideImage);
          }

          let pictureBuffer = null;
          if (pictureSource.toLowerCase() === 'reply') {
            const quoted = m.quoted;
            if (!quoted) return await m.reply.error(strings.common.replyToImage);
            try {
              pictureBuffer = await quoted.download();
            } catch (err) {
              return await m.reply.error(fill(strings.common.failedAction, { action: TEXT.downloadRepliedAction, error: err.message }));
            }
          } else if (pictureSource.startsWith('http')) {
            try {
              const res = await fetch(pictureSource);
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              pictureBuffer = Buffer.from(await res.arrayBuffer());
            } catch (err) {
              return await m.reply.error(fill(strings.common.failedAction, { action: TEXT.downloadImageAction, error: err.message }));
            }
          } else {
            return await m.reply.error(TEXT.invalidImageSourceShort);
          }

          await m.react('⏳');
          const resolved = await _resolveChannel(sock, targetKey);
          if (!resolved) return await m.reply.error(TEXT.resolveFailedShort);

          await sock.newsletterUpdatePicture(resolved.jid, pictureBuffer);
          await m.reply.success(TEXT.pictureUpdated);
          break;
        }

        case 'name': {
          if (!isOwner) return await m.reply.error(fill(TEXT.ownerOnlyAction, { action: TEXT.actions.updateName }));
          const targetKey = args[1];
          const newName = args.slice(2).join(' ');
          if (!targetKey || !newName) {
            return await m.reply.error(fill(TEXT.usageName, { prefix: p }));
          }
          await m.react('⏳');
          const resolved = await _resolveChannel(sock, targetKey);
          if (!resolved) return await m.reply.error(TEXT.resolveFailedShort);
          await sock.newsletterUpdateName(resolved.jid, newName);
          await m.reply.success(fill(TEXT.renamed, { name: newName }));
          break;
        }

        case 'desc':
        case 'description': {
          if (!isOwner) return await m.reply.error(fill(TEXT.ownerOnlyAction, { action: TEXT.actions.updateDescription }));
          const targetKey = args[1];
          const newDesc = args.slice(2).join(' ');
          if (!targetKey || !newDesc) {
            return await m.reply.error(fill(TEXT.usageDesc, { prefix: p }));
          }
          await m.react('⏳');
          const resolved = await _resolveChannel(sock, targetKey);
          if (!resolved) return await m.reply.error(TEXT.resolveFailedShort);
          await sock.newsletterUpdateDescription(resolved.jid, newDesc);
          await m.reply.success(TEXT.descriptionUpdated);
          break;
        }

        case 'delete': {
          if (!isOwner) return await m.reply.error(fill(TEXT.ownerOnlyAction, { action: TEXT.actions.delete }));
          const targetKey = args[1];
          if (!targetKey) return await m.reply.error(fill(TEXT.usageDelete, { prefix: p }));
          await m.react('⏳');
          const resolved = await _resolveChannel(sock, targetKey);
          if (!resolved) return await m.reply.error(TEXT.resolveFailedShort);
          await sock.newsletterDelete(resolved.jid);
          await m.reply.success(TEXT.deleted);
          break;
        }

        case 'list':
        case 'subscribed': {
          await m.react('⏳');
          const result = await sock.newsletterSubscribed();
          if (!result || !result.length) {
            return await m.reply.info(TEXT.noSubscribed, TEXT.channelsTitle);
          }
          await richTableCard(sock, m.from, {
            title: fill(TEXT.subscribedTitle, { count: result.length }),
            headers: [TEXT.labels.channel, TEXT.labels.id, TEXT.labels.subs],
            rows: result.slice(0, 20).map((ch) => [
              String(ch.name || ch.thread_metadata?.name?.text || TEXT.unknown).slice(0, 28),
              String(ch.id || '').split('@')[0].slice(0, 18),
              String(ch.subscribers || ch.thread_metadata?.subscribers_count || '-'),
            ]),
            footer: fill(TEXT.listFooter, { prefix: p }),
          }, { quoted: m });
          break;
        }

        case 'subscribers':
        case 'subs': {
          const targetKey = args[1];
          if (!targetKey) return await m.reply.error(fill(TEXT.usageSubscribers, { prefix: p }));
          await m.react('⏳');
          const resolved = await _resolveChannel(sock, targetKey);
          if (!resolved) return await m.reply.error(TEXT.resolveFailedShort);
          const result = await sock.newsletterSubscribers(resolved.jid);
          const count = result?.subscribers_count || result?.subscribers || TEXT.unknown;
          await m.reply.info(fill(TEXT.subscribers, { count }), TEXT.subscribersTitle);
          break;
        }

        default:
          await _sendHelp(m, p);
          break;
      }
    } catch (err) {
      console.error('Channel operation failed:', err);
      await m.reply.error(fill(strings.common.failedAction, { action: TEXT.operationAction, error: err.message || err }));
    }
  }
};

async function _resolveChannel(sock, input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();

  try {
    if (trimmed.endsWith('@newsletter')) {
      const metadata = await sock.newsletterMetadata('jid', trimmed);
      return { jid: trimmed, metadata };
    }

    if (typeof sock.newsletterResolve === 'function') {
      return await sock.newsletterResolve(trimmed);
    }

    const match = trimmed.match(/(?:whatsapp\.com\/channel\/)([A-Za-z0-9]+)/);
    if (match) {
      const inviteCode = match[1];
      const metadata = await sock.newsletterMetadata('INVITE', inviteCode);
      if (metadata && metadata.id) {
        return { jid: metadata.id, metadata };
      }
    } else if (/^[A-Za-z0-9]{15,}$/.test(trimmed)) {
      // Raw invite code
      const metadata = await sock.newsletterMetadata('INVITE', trimmed);
      if (metadata && metadata.id) {
        return { jid: metadata.id, metadata };
      }
    }
  } catch (err) {
    console.error('[channel] _resolveChannel error:', err.message || err);
  }

  return null;
}

async function _sendHelp(m, p) {
  await m.reply.info(fill(TEXT.help, { prefix: p }), TEXT.helpTitle);
}
