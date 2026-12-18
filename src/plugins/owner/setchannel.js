import { db } from '../../database/db.js';
import { isChannelJid } from '../../lib/menuContext.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Sets/clears the channel pill on menu cards: .setchannel <...@newsletter> | off",
  channelPillRemovedNo: "Channel pill removed — no channel will be shown on cards or replies.",
  curSetSetchannelNewsletter: "{cur}\n\n• Set: `.setchannel <...@newsletter>`\n• Custom name: `.setchannel <name> <...@newsletter>`\n• Remove: `.setchannel off`\n• Invite link: `.setchannel link <url>`\n\nGrab a channel JID with `.channel info <link>` or `.channel list`.",
  channelPill: "📢 CHANNEL PILL",
  usageSetchannelLinkInvite: "Usage: `.setchannel link <invite-url>` — the share link shown on the Inner Circle promo.",
  innerCircleInviteLink: "Inner Circle invite link set: {url}",
  doesNotLookLike: "That does not look like a channel JID. Expected something like `123456789@newsletter` — get it via `.channel info <link>`.",
  menuCardsWillNow: "Menu cards will now show the pill: *{user}*",
  noChannelPillYet: "No channel pill set yet.",
  currentPill: "Current pill: *{name}*\n`{id}`",
};

export default {
  name: 'setchannel',
  aliases: [],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, args }) => {
    const sub = args[0]?.toLowerCase();

    if (sub === 'off') {
      db.setSettings({ channelId: undefined, channelName: undefined, channelPillOff: true });
      return await m.reply.success(TEXT.channelPillRemovedNo);
    }

    if (!sub || !args.length) {
      const current = db.getSettings?.() || {};
      const cur = current.channelId
        ? fill(TEXT.currentPill, { name: current.channelName || current.channelId, id: current.channelId })
        : TEXT.noChannelPillYet;
      return await m.reply.info(
        fill(TEXT.curSetSetchannelNewsletter, { cur: cur }),
        TEXT.channelPill,
      );
    }

    // .setchannel link <invite-url> — set the share link used by the
    // privilege promo (menu footer, welcome text, invite card)
    if (sub === 'link') {
      const url = args.slice(1).join('').match(/https?:\/\/\S+/)?.[0];
      if (!url) return await m.reply.warn(TEXT.usageSetchannelLinkInvite);
      db.setSettings({ channelInvite: url });
      await m.react('✅');
      return await m.reply.success(fill(TEXT.innerCircleInviteLink, { url: url }));
    }

    // .setchannel <name> <jid>  (also grabs a stray invite URL, if present)
    let jid = null, name = null, invite = null;
    for (let i = 0; i < args.length; i++) {
      if (isChannelJid(args[i])) { jid = args[i]; name = args.slice(0, i).join(' ') || null; }
      const u = args[i].match(/https?:\/\/\S+/);
      if (u) invite = u[0];
    }
    if (!jid) {
      return await m.reply.warn(TEXT.doesNotLookLike);
    }

    db.setSettings({ channelId: jid, channelName: name || jid.split('@')[0], ...(invite ? { channelInvite: invite } : {}), channelPillOff: false });
    await m.react('✅');
    return await m.reply.success(fill(TEXT.menuCardsWillNow, { user: name || jid.split('@')[0] }));
  },
};
