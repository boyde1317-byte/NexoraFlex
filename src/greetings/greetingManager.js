import { greetingConfig } from './greetingConfig.js';
import { greetingRenderer } from './greetingRenderer.js';
import { messageFormatter } from '../ui/messageFormatter.js';
import { mentionLabel, resolveMentionJid } from '../lib/text.js';
import { sendAdminAlert } from './adminAlert.js';
import { resolveDisplayIdentity } from '../lib/identity.js';
import { strings, fill } from '../../config/strings.js';

// Edit text here
const TEXT = { thisGroup: 'this group' };

async function userLabel(sock, jid, groupJid) {
  let label = mentionLabel(jid);
  if (label === '@member' || label === '@') {
    const id = await resolveDisplayIdentity(sock, jid, groupJid).catch(() => null);
    if (id?.username) label = `@${id.username}`;
    else if (id?.number) label = `@${id.number}`;
    else if (id?.pushName) label = `@${id.pushName}`;
    else label = '@member';
  }
  return label;
}

export const greetingManager = {
  async handleJoin(sock, jid, userJid) {
    await greetingRenderer.renderAndSend({ sock, jid, userJid, isWelcome: true });

    try {
      const metadata = await sock.groupMetadata(jid);
      const count = metadata.participants?.length ?? 0;
      if (count > 0 && (count % 50 === 0 || count === 10 || count === 100 || count === 500)) {
        const resolvedJid = await resolveMentionJid(sock, userJid, jid);
        const title = `🏆 ${strings.greetings.milestoneTitle}`;
        const text = fill(strings.greetings.milestoneBody, {
          group: metadata.subject, count, user: mentionLabel(resolvedJid),
        });
        await sock.sendMessage(jid, { text: messageFormatter.info(text, title), mentions: [resolvedJid] });
      }
    } catch (err) {
      console.error('[GREETING MANAGER] Milestone check error:', err.message || err);
    }
  },

  async handleLeave(sock, jid, userJid) {
    await greetingRenderer.renderAndSend({ sock, jid, userJid, isWelcome: false });
  },

  async handlePromotion(sock, jid, userJids) {
    try {
      const metadata = await sock.groupMetadata(jid);
      const groupName = metadata.subject || TEXT.thisGroup;
      for (const userJid of userJids) {
        const resolvedJid = await resolveMentionJid(sock, userJid, jid);
        const text = fill(strings.greetings.promotion, { user: await userLabel(sock, resolvedJid, jid), group: groupName });
        // Quoted synthetic group-invite card, not a bare text line.
        await sendAdminAlert(sock, jid, {
          text: messageFormatter.info(text, strings.greetings.promotionTitle),
          resolvedJid,
          groupName,
          isPromotion: true,
        });
      }
    } catch (err) {
      console.error('[GREETING MANAGER] Promotion handler error:', err.message || err);
    }
  },

  async handleDemotion(sock, jid, userJids) {
    try {
      const metadata = await sock.groupMetadata(jid);
      const groupName = metadata.subject || TEXT.thisGroup;
      for (const userJid of userJids) {
        const resolvedJid = await resolveMentionJid(sock, userJid, jid);
        const text = fill(strings.greetings.demotion, { user: await userLabel(sock, resolvedJid, jid), group: groupName });
        await sendAdminAlert(sock, jid, {
          text: messageFormatter.info(text, strings.greetings.demotionTitle),
          resolvedJid,
          groupName,
          isPromotion: false,
        });
      }
    } catch (err) {
      console.error('[GREETING MANAGER] Demotion handler error:', err.message || err);
    }
  }
};

export default greetingManager;
