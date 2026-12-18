import { selectMenu, actionCardWithAd } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Toggle snitch mode. Deleted messages are reposted with the sender named.',
  onLabel2: '✅ ON',
  offLabel2: '❌ OFF',
  text: '🛡️ *ANTI-DELETE (SNITCH MODE)*\n\nCurrent status: *{status}*\n\nWhen someone deletes a message, the bot reposts what they tried to hide.',
  footer: 'Nothing gets quietly deleted',
  title: '⚙️ Anti-Delete Settings ({status})',
  title2: 'Mode Control',
  title3: '✅ Enable Snitch Mode',
  rowDescription: 'Repost deleted messages with the sender named',
  title4: '❌ Disable Snitch Mode',
  rowDescription2: 'Let deletions pass silently',
  title5: '📊 Check Status',
  rowDescription3: 'Show current mode',
  title6: 'Related Settings',
  title7: '👁️ Anti-View-Once',
  rowDescription4: 'Auto-save view-once media',
  title8: '📋 Group Info',
  rowDescription5: 'View group details',
  text2: '🛡️ *ANTI-DELETE STATUS*\n\nSnitch mode is currently *{value}* in this group.',
  footer2: 'Deleted messages are being reposted.',
  footer3: 'Deletions pass silently.',
  label: 'Disable Now',
  label2: 'Enable Now',
  label3: 'Group Info',
  title9: 'ANTI-DELETE',
  body: 'Enabled',
  body2: 'Disabled',
  result: '🔒 *Snitch mode ENABLED*\n\nDeleted messages will be reposted with the original sender named. Text is preserved verbatim.',
  result2: '🔓 *Snitch mode DISABLED*\n\nMembers can delete messages quietly again.',
  footer4: 'Setting saved for this group',
  label4: 'Disable Again',
  label5: 'Re-enable',
  label6: 'Anti-View-Once Settings',
  body3: 'Setting saved',
  onLabel: '✅ Enabled',
  offLabel: '❌ Disabled',
};

export default {
  name: 'antidelete',
  aliases: ['snitch', 'antidelt'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  cooldown: 3000,
  execute: async ({ m, sock, args, db, prefix }) => {
    const p         = prefix || '.';
    const groupData = db.getGroup(m.from);
    const sub       = args[0]?.toLowerCase();

    if (!sub || !['on', 'off', 'status'].includes(sub)) {
      const status = groupData.antidelete ? TEXT.onLabel2 : TEXT.offLabel2;
      return await selectMenu(sock, m.from, {
        text:   fill(TEXT.text, { status }),
        footer: TEXT.footer,
      }, fill(TEXT.title, { status }), [
        { title: TEXT.title2, rows: [
          { id: `${p}antidelete on`,     title: TEXT.title3,  description: TEXT.rowDescription },
          { id: `${p}antidelete off`,    title: TEXT.title4, description: TEXT.rowDescription2 },
          { id: `${p}antidelete status`, title: TEXT.title5,       description: TEXT.rowDescription3 },
        ]},
        { title: TEXT.title6, rows: [
          { id: `${p}antiviewonce`, title: TEXT.title7, description: TEXT.rowDescription4 },
          { id: `${p}groupinfo`,    title: TEXT.title8,       description: TEXT.rowDescription5 },
        ]},
      ], [], { quoted: m });
    }

    if (sub === 'status') {
      const enabled = groupData.antidelete;
      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text:   fill(TEXT.text2, { value: enabled ? TEXT.onLabel : TEXT.offLabel }),
        footer: enabled ? TEXT.footer2 : TEXT.footer3,
      }, [
        { label: enabled ? TEXT.label : TEXT.label2, cmd: `${p}antidelete ${enabled ? 'off' : 'on'}` },
        { label: TEXT.label3,                               cmd: `${p}groupinfo` },
      ], { title: TEXT.title9, body: enabled ? TEXT.body : TEXT.body2, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
    }

    const enable = sub === 'on';
    db.setGroup(m.from, { antidelete: enable });

    const resultText = enable
      ? TEXT.result
      : TEXT.result2;

    const thumbnailUrl = await getBrandThumbnail();
    return await actionCardWithAd(sock, m.from, {
      text:   resultText,
      footer: TEXT.footer4,
    }, [
      { label: enable ? TEXT.label4 : TEXT.label5, cmd: `${p}antidelete ${enable ? 'off' : 'on'}` },
      { label: TEXT.label6,               cmd: `${p}antiviewonce` },
    ], { title: TEXT.title9, body: TEXT.body3, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
  },
};
