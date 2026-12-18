/**
 * chanreact.js — Channel (newsletter) reaction management.
 *
 */
import { actionCardWithAd } from '../../lib/interactiveKit.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "React to a Channel post (or remove the reaction). Usage: .chanreact <channel post link> <emoji> | .chanreact off <link>",
  usagePrefixChanreactChannel: "Usage: `{prefix}chanreact <channel post link> <emoji>`\n`{prefix}chanreact off <channel post link>`\n\nPost links look like `https://whatsapp.com/channel/xxxxx/123` — open a channel post → Share → Copy link.",
  titleChannelReactions: "CHANNEL REACTIONS",
  reactionRemoved: "REACTION REMOVED",
  reactionSent: "REACTION SENT",
  reactionResult: "{emoji} *{result}*\n\n📢 {channel}\n#{postId}{note}",
  reactionNote: "\n\n{emoji} now shows on that post.",
  channelFallback: "Channel",
  thatLinkHasNo: "That link has no post id. Copy the link *from a specific post* (Share → Copy link) — it ends with a number.",
  whichEmojiExamplePrefix: "Which emoji? Example: `{prefix}chanreact {linkArg} 🔥`",
  couldNotResolveChannel: "Could not resolve that channel link — it may be invalid or the channel was deleted.",
  channelReactionFailedError: "Channel reaction failed: {error}. The bot may need to follow the channel first, or the post id is wrong.",
  footerNexoraMdByAizen: "© NEXORA MD by Aizen",
  labelMyChannels: "My Channels",
};

const parseLink = (raw) => {
  const s = String(raw || '').trim();
  // channel post link (with optional trailing post id)
  const m = s.match(/(?:https?:\/\/)?(?:www\.)?whatsapp\.com\/channel\/([A-Za-z0-9_-]+)(?:\/(\d+))?/i);
  if (m) return { code: m[1], postId: m[2] || null };
  // raw "code/postId" shorthand
  const s2 = s.match(/^([A-Za-z0-9_-]{10,})(?:\/(\d+))?$/);
  if (s2) return { code: s2[1], postId: s2[2] || null };
  return null;
};

const looksEmoji = (s) => {
  const t = String(s || '').trim();
  if (!t || t.length > 16 || /\s/.test(t)) return false;
  // accept emoji (any) plus optional variation selectors / ZWJ sequences
  return /\p{Extended_Pictographic}/u.test(t);
};

export default {
  name: 'chanreact',
  aliases: ['chreact', 'creact', 'chanreaction'],
  category: 'channel',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 4000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';

    if (!(await m.isOwner)) {
      return await m.reply.warn(strings.permissions.ownerOnly);
    }

    const remove = (args[0]?.toLowerCase() === 'off');
    const rest    = remove ? args.slice(1) : args;

    const linkArg = rest.find((a) => parseLink(a));
    const emojiArg = rest.find((a) => a !== linkArg && looksEmoji(a));

    if (!linkArg) {
      return await m.reply.info(
        fill(TEXT.usagePrefixChanreactChannel, { prefix: (p) }),
        TEXT.titleChannelReactions
      );
    }

    const { code, postId } = parseLink(linkArg);
    if (!postId) {
      return await m.reply.warn(TEXT.thatLinkHasNo);
    }
    if (!remove && !emojiArg) {
      return await m.reply.warn(fill(TEXT.whichEmojiExamplePrefix, { prefix: (p), linkArg }));
    }

    await m.react('⏳');

    // resolve the invite code → channel JID + metadata
    let resolved = null;
    try {
      resolved = await sock.newsletterResolve(linkArg) || await sock.newsletterResolve(code);
    } catch (_) { /* fall through to metadata */ }
    if (!resolved?.jid) {
      try {
        const meta = await sock.newsletterMetadata('invite', code);
        resolved = { jid: meta?.id, metadata: meta };
      } catch (_) { /* handled below */ }
    }
    if (!resolved?.jid) {
      return await m.reply.error(TEXT.couldNotResolveChannel);
    }

    try {
      await sock.newsletterReactMessage(resolved.jid, postId, remove ? '' : emojiArg);
      await m.react(remove ? '🗑️' : emojiArg || '✅');

      return await actionCardWithAd(sock, m.from, {
        text: fill(TEXT.reactionResult, {
          emoji: (remove ? '🗑️' : emojiArg),
          result: (remove ? TEXT.reactionRemoved : TEXT.reactionSent),
          channel: (resolved.metadata?.name ? `*${String(resolved.metadata.name).slice(0, 40)}*` : TEXT.channelFallback),
          postId,
          note: (remove ? '' : fill(TEXT.reactionNote, { emoji: (emojiArg) })),
        }),
        footer: TEXT.footerNexoraMdByAizen,
      }, [
        { label: TEXT.labelMyChannels, cmd: `${p}channels` },
      ], { title: TEXT.titleChannelReactions, body: remove ? 'removed' : 'sent' }, { quoted: m });
    } catch (err) {
      await m.react('❌');
      return await m.reply.error(fill(TEXT.channelReactionFailedError, { error: (err.message) }));
    }
  },
};
