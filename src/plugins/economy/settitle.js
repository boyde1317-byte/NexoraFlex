/**
 * settitle.js — Set a custom title on your profile (purchased from shop).
 *
 * Users who bought 'Custom Title' from the shop can set a short title
 * that appears on their profile card. This is a user-level command
 * (not owner-only) gated by the customTitle flag in user data.
 */
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Set a custom title on your profile (requires shop purchase). Max {maxTitleLength} chars.",
  youHavenPurchasedCustom: "You haven't purchased the *Custom Title* perk yet.\n\nBuy it from the shop with `{prefix}shop buy title` (500 🪙).",
  usagePrefixSettitleTitle: "Usage: `{prefix}settitle <your title>`\n\nCurrent title: {current}\n\nClear it with `{prefix}settitle clear`",
  titleCustomTitle: "CUSTOM TITLE",
  customTitleCleared: "✅ Custom title cleared.",
  titleTooLongMax: "Title too long — max {maxTitleLength} characters. Yours is {count}.",
  titleSetTitleWill: "✅ Title set to: *{title}*\n\nIt will appear on your profile card.",
};

const MAX_TITLE_LENGTH = 30;

export default {
  name: 'settitle',
  aliases: ['title', 'mytitle'],
  category: 'economy',
  description: fill(TEXT.description, { maxTitleLength: (MAX_TITLE_LENGTH) }),
  cooldown: 3000,
  execute: async ({ m, db, args, prefix }) => {
    const p = prefix || '.';
    const userData = db.getUser(m.sender);

    if (!userData.customTitle) {
      return await m.reply.warn(
        fill(TEXT.youHavenPurchasedCustom, { prefix: (p) })
      );
    }

    const title = args.join(' ').trim();

    if (!title) {
      const current = userData.title || '*(not set)*';
      return await m.reply.info(
        fill(TEXT.usagePrefixSettitleTitle, { prefix: (p), current }),
        TEXT.titleCustomTitle
      );
    }

    if (title.toLowerCase() === 'clear' || title.toLowerCase() === 'remove') {
      db.setUser(m.sender, { title: null });
      return await m.reply.success(TEXT.customTitleCleared);
    }

    if (title.length > MAX_TITLE_LENGTH) {
      return await m.reply.warn(fill(TEXT.titleTooLongMax, { maxTitleLength: (MAX_TITLE_LENGTH), count: (title.length) }));
    }

    db.setUser(m.sender, { title });
    return await m.reply.success(fill(TEXT.titleSetTitleWill, { title }));
  }
};
