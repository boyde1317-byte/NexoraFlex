import { selectMenu, actionCardWithAd } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Keeps this group protected from spam.',
  onLabel: '✅ ON',
  offLabel: '❌ OFF',
  text: '🛡️ Anti-spam is currently *{status}*.\n\nThis group is protected — just chat normally. 🙂',
  footer: 'Protects against flood spam',
  title: '⚙️ Anti-Spam Settings ({status})',
  title2: 'Protection Control',
  title3: '✅ Enable Protection',
  rowDescription: 'Keep this group protected',
  title4: '❌ Disable Protection',
  rowDescription2: 'Turn protection off',
  title5: '📊 Check Status',
  rowDescription3: 'Show current protection state',
  title6: 'Related Settings',
  title7: '🔗 Anti-Link',
  rowDescription4: 'Link protection settings',
  title8: '🖼️ Anti-Sticker',
  rowDescription5: 'Sticker protection settings',
  onLabel2: '✅ Enabled',
  offLabel2: '❌ Disabled',
  text2: '🛡️ Anti-spam is *{status}* in this group.\n\nAll good — just chat normally. 🙂',
  footer2: 'This group is protected',
  footer3: 'Protection is off',
  label: 'Disable',
  label2: 'Enable',
  title9: 'ANTI-SPAM',
  result: '🛡️ Anti-spam is on — this group is protected. 🙂',
  result2: '🛡️ Anti-spam is off for this group.',
  footer4: 'Setting saved for this group',
  label4: 'Disable',
  label5: 'Enable',
  body: 'Setting saved',
};

export default {
  name: 'antispam',
  aliases: ['antiflood', 'noflood'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  cooldown: 3000,
  execute: async ({ m, sock, args, db, prefix }) => {
    const p         = prefix || '.';
    const groupData = db.getGroup(m.from);
    const sub       = args[0]?.toLowerCase();

    if (!sub || !['on', 'off', 'status'].includes(sub)) {
      const status = groupData.antispam ? TEXT.onLabel : TEXT.offLabel;
      return await selectMenu(sock, m.from, {
        text:   fill(TEXT.text, { status }),
        footer: TEXT.footer,
      }, fill(TEXT.title, { status }), [
        { title: TEXT.title2, rows: [
          { id: `${p}antispam on`,     title: TEXT.title3,  description: TEXT.rowDescription },
          { id: `${p}antispam off`,    title: TEXT.title4, description: TEXT.rowDescription2 },
          { id: `${p}antispam status`, title: TEXT.title5,       description: TEXT.rowDescription3 },
        ]},
        { title: TEXT.title6, rows: [
          { id: `${p}antilink`,     title: TEXT.title7,   description: TEXT.rowDescription4 },
          { id: `${p}antisticker`,  title: TEXT.title8, description: TEXT.rowDescription5 },
        ]},
      ], [], { quoted: m });
    }

    if (sub === 'status') {
      const enabled = groupData.antispam;
      const status  = enabled ? TEXT.onLabel2 : TEXT.offLabel2;
      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text:   fill(TEXT.text2, { status }),
        footer: enabled ? TEXT.footer2 : TEXT.footer3,
      }, [
        { label: enabled ? TEXT.label : TEXT.label2, cmd: `${p}antispam ${enabled ? 'off' : 'on'}` },
      ], { title: TEXT.title9, body: status, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
    }

    const enable = sub === 'on';
    db.setGroup(m.from, { antispam: enable });

    const resultText = enable
      ? TEXT.result
      : TEXT.result2;

    const thumbnailUrl = await getBrandThumbnail();
    return await actionCardWithAd(sock, m.from, {
      text:   resultText,
      footer: TEXT.footer4,
    }, [
      { label: enable ? TEXT.label4 : TEXT.label5, cmd: `${p}antispam ${enable ? 'off' : 'on'}` },
    ], { title: TEXT.title9, body: TEXT.body, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
  },
};
