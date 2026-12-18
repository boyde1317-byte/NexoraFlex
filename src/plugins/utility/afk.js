import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { actionCardWithAd } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { formatDuration } from '../../lib/utils.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Set yourself as AFK. Anyone who mentions or replies to you is notified automatically.',
  empty: 'No reason given',
  empty2: 'You are no longer marked as AFK.',
  text: '💤 *AFK MODE ON*\n\nReason: {reason}\n\nAnyone who mentions or replies to you will be notified.',
  footer: 'Send any message, or tap below, to come back',
  label: 'Clear AFK Now',
  title: '💤 AFK MODE',
  title2: '💤 AFK MODE ON',
  title3: 'Reason: {reason}',
  title4: 'Anyone who mentions or replies to you will be notified.',
  title5: 'Send any message to come back automatically.',
};

export default {
  name: 'afk',
  aliases: ['away'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 2000,
  execute: async ({ m, sock, db, args, prefix }) => {
    const p = prefix || '.';
    const reason = args.join(' ').trim() || TEXT.empty;
    const userData = db.getUser(m.sender);

    if (userData.afk?.active) {
      db.setUser(m.sender, { afk: { active: false } });
      return await m.reply.success(TEXT.empty2);
    }

    db.setUser(m.sender, { afk: { active: true, reason, since: Date.now() } });

    try {
      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text: fill(TEXT.text, { reason }),
        footer: TEXT.footer,
      }, [
        { label: TEXT.label,    cmd: `${p}afk` },
      ], {
        title: TEXT.title,
        body:  reason,
        thumbnailUrl,
        originalImageUrl: thumbnailUrl,
      }, { quoted: m });
    } catch (err) {
      console.warn('[afk] actionCardWithAd failed, plain text:', err.message);
      return await m.reply(asciiBuilder.box(TEXT.title2, [
        fill(TEXT.title3, { reason }),
        '',
        TEXT.title4,
        TEXT.title5,
      ]), { contextInfo: buildEnrichedContextInfo() });
    }
  }
};
