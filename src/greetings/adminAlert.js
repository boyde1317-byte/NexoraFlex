// Promote/demote alerts quoted by a synthetic group-invite card
// (inviteCode 'null' is cosmetic — no real invite is created).
import sharp from 'sharp';
import { buildFakeGroupInviteQuote } from '../lib/waUtils.js';
import { imageManager } from '../images/imageManager.js';
import { strings } from '../../config/strings.js';

// Edit text here
const TEXT = { thisGroup: 'this group' };

// Thumbnails ride inside the stanza — keep them small.
const THUMB_WIDTH = 320;
const THUMB_QUALITY = 68;

const toThumb = async (input) => {
  try {
    return await sharp(input)
      .resize(THUMB_WIDTH, THUMB_WIDTH, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: THUMB_QUALITY })
      .toBuffer();
  } catch {
    return null;
  }
};

export async function resolveGroupThumbnail(sock, jid) {
  try {
    const iconUrl = await sock.profilePictureUrl(jid, 'image');
    if (iconUrl) {
      const res = await fetch(iconUrl);
      if (res.ok) {
        const thumb = await toThumb(Buffer.from(await res.arrayBuffer()));
        if (thumb) return thumb;
      }
    }
  } catch { /* fall through to the banner */ }

  try {
    const img = await imageManager.getMenuImage(5);
    if (img?.buffer) return await toThumb(img.buffer);
    if (img?.source?.startsWith?.('http')) {
      const res = await fetch(img.source);
      if (res.ok) return await toThumb(Buffer.from(await res.arrayBuffer()));
    }
  } catch { /* card renders without a picture */ }

  return null;
}

export function buildAdminQuote({ groupJid, groupName, isPromotion, thumbnail = null } = {}) {
  return buildFakeGroupInviteQuote({
    groupJid,
    inviteCode: 'null',
    groupName: groupName || TEXT.thisGroup,
    caption: isPromotion ? `🎖️ ${strings.greetings.promotionTitle}` : `📉 ${strings.greetings.demotionTitle}`,
    jpegThumbnail: thumbnail || undefined,
  });
}

export async function sendAdminAlert(sock, jid, { text, resolvedJid, groupName, isPromotion } = {}) {
  const thumbnail = await resolveGroupThumbnail(sock, jid);
  const quote = buildAdminQuote({ groupJid: jid, groupName, isPromotion, thumbnail });

  return sock.sendMessage(
    jid,
    { text, mentions: resolvedJid ? [resolvedJid] : [] },
    { quoted: quote }
  );
}

export default sendAdminAlert;
