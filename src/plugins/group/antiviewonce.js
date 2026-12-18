import { selectMenu, actionCardWithAd } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Toggle view-once rescue. View-once media is auto-saved and reposted by the bot.',
  onLabel2: '✅ ON',
  offLabel2: '❌ OFF',
  text: '👁️ *ANTI-VIEW-ONCE RESCUE*\n\nCurrent status: *{status}*\n\nView-once photos, videos and voice notes sent here are auto-saved and reposted — nothing disappears.',
  footer: 'Rescues expiring media',
  title: '⚙️ Anti-View-Once Settings ({status})',
  title2: 'Mode Control',
  title3: '✅ Enable Rescue',
  rowDescription: 'Auto-save and repost view-once media',
  title4: '❌ Disable Rescue',
  rowDescription2: 'Let view-once media expire normally',
  title5: '📊 Check Status',
  rowDescription3: 'Show current mode',
  title6: 'Related Settings',
  title7: '🗑️ Anti-Delete',
  rowDescription4: 'Snitch deleted messages',
  title8: '📋 Group Info',
  rowDescription5: 'View group details',
  text2: '👁️ *ANTI-VIEW-ONCE STATUS*\n\nView-once rescue is currently *{value}* in this group.',
  footer2: 'View-once media is being rescued.',
  footer3: 'View-once media expires normally.',
  label: 'Disable Now',
  label2: 'Enable Now',
  label3: 'Group Info',
  title9: 'ANTI-VIEW-ONCE',
  body: 'Enabled',
  body2: 'Disabled',
  result: '👁️ *View-once rescue ENABLED*\n\nEvery view-once photo, video and voice note will be saved and reposted with the sender named.',
  result2: '👁️ *View-once rescue DISABLED*\n\nView-once media will disappear as WhatsApp intended.',
  footer4: 'Setting saved for this group',
  label4: 'Disable Again',
  label5: 'Re-enable',
  label6: 'Anti-Delete Settings',
  body3: 'Setting saved',
  onLabel: '✅ Enabled',
  offLabel: '❌ Disabled',
};

export default {
  name: 'antiviewonce',
  aliases: ['antivo', 'noviewonce'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  cooldown: 3000,
  execute: async ({ m, sock, args, db, prefix }) => {
    const p         = prefix || '.';
    const groupData = db.getGroup(m.from);
    const sub       = args[0]?.toLowerCase();

    if (!sub || !['on', 'off', 'status'].includes(sub)) {
      const status = groupData.antiviewonce ? TEXT.onLabel2 : TEXT.offLabel2;
      return await selectMenu(sock, m.from, {
        text:   fill(TEXT.text, { status }),
        footer: TEXT.footer,
      }, fill(TEXT.title, { status }), [
        { title: TEXT.title2, rows: [
          { id: `${p}antiviewonce on`,     title: TEXT.title3,  description: TEXT.rowDescription },
          { id: `${p}antiviewonce off`,    title: TEXT.title4, description: TEXT.rowDescription2 },
          { id: `${p}antiviewonce status`, title: TEXT.title5,   description: TEXT.rowDescription3 },
        ]},
        { title: TEXT.title6, rows: [
          { id: `${p}antidelete`, title: TEXT.title7, description: TEXT.rowDescription4 },
          { id: `${p}groupinfo`,  title: TEXT.title8,   description: TEXT.rowDescription5 },
        ]},
      ], [], { quoted: m });
    }

    if (sub === 'status') {
      const enabled = groupData.antiviewonce;
      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text:   fill(TEXT.text2, { value: enabled ? TEXT.onLabel : TEXT.offLabel }),
        footer: enabled ? TEXT.footer2 : TEXT.footer3,
      }, [
        { label: enabled ? TEXT.label : TEXT.label2, cmd: `${p}antiviewonce ${enabled ? 'off' : 'on'}` },
        { label: TEXT.label3,                               cmd: `${p}groupinfo` },
      ], { title: TEXT.title9, body: enabled ? TEXT.body : TEXT.body2, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
    }

    const enable = sub === 'on';
    db.setGroup(m.from, { antiviewonce: enable });

    const resultText = enable
      ? TEXT.result
      : TEXT.result2;

    const thumbnailUrl = await getBrandThumbnail();
    return await actionCardWithAd(sock, m.from, {
      text:   resultText,
      footer: TEXT.footer4,
    }, [
      { label: enable ? TEXT.label4 : TEXT.label5, cmd: `${p}antiviewonce ${enable ? 'off' : 'on'}` },
      { label: TEXT.label6,                   cmd: `${p}antidelete` },
    ], { title: TEXT.title9, body: TEXT.body3, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
  },
};
