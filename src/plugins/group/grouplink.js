import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Gets or resets the group invite link. Use `.grouplink reset` to revoke and generate a new one.',
  message: 'Old invite link revoked! Generating new link...',
  failed: 'Could not retrieve invite link. Make sure I am a group admin.',
  message2: '🔗 *Group Invite Link*\n\n{link}\n\n_Tap to join • Share responsibly_{value}',
  label: '📋 Copy Link',
  label2: '♻️ Reset Link',
  note: '\n\n♻️ _This is a new link — the old one has been revoked._',
};

export default {
  name: 'grouplink',
  aliases: ['invitelink', 'invite'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true, botAdmin: true },
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const doReset = args[0]?.toLowerCase() === 'reset' || args[0]?.toLowerCase() === 'revoke';

    await withReactionStatus(m, async () => {
      if (doReset) {
        await sock.groupRevokeInvite(m.from);
        await m.reply.success(TEXT.message);
      }

      const code = await sock.groupInviteCode(m.from);
      if (!code) throw new Error(TEXT.failed);

      const link = `https://chat.whatsapp.com/${code}`;
      const text = fill(TEXT.message2, { link, value: doReset ? TEXT.note : '' });
      try {
        await mixedCard(sock, m.from, { text }, [
          { kind: 'copy',   label: TEXT.label,     value: link },
          { kind: 'action', label: TEXT.label2,    cmd: `${p}grouplink reset` },
        ], { quoted: m });
      } catch (_) {
        await m.reply(text);
      }
    });
  }
};
