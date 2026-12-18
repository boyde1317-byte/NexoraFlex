import { selectMenu, actionCardWithAd } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Toggle anti-sticker protection. Non-admin stickers are auto-deleted and warned.',
  onLabel: '✅ ON',
  offLabel: '❌ OFF',
  text: '🛡️ *ANTI-STICKER PROTECTION*\n\nCurrent status: *{status}*\n\nSelect an action from the list below:',
  footer: 'Protects against sticker spam from non-admins',
  title: '⚙️ Anti-Sticker Settings ({status})',
  title2: 'Protection Control',
  title3: '✅ Enable Protection',
  rowDescription: 'Delete stickers from non-admins + warn sender',
  title4: '❌ Disable Protection',
  rowDescription2: 'Allow all members to send stickers',
  title5: '📊 Check Status',
  rowDescription3: 'Show current protection state',
  title6: 'Related Settings',
  title7: '🔗 Anti-Link',
  rowDescription4: 'Link protection settings',
  title8: '📋 Group Info',
  rowDescription5: 'View group details and stats',
  onLabel2: '✅ Enabled',
  offLabel2: '❌ Disabled',
  text2: '🛡️ *ANTI-STICKER STATUS*\n\nAnti-sticker protection is currently *{status}* in this group.',
  footer2: 'Non-admin stickers are being deleted.',
  footer3: 'All members can send stickers freely.',
  label: 'Disable Now',
  label2: 'Enable Now',
  label3: 'Group Info',
  title9: 'ANTI-STICKER',
  result: '🔒 *Anti-sticker protection ENABLED*\n\nStickers sent by non-admins will be deleted and the sender warned. 3 warnings = removal.',
  result2: '🔓 *Anti-sticker protection DISABLED*\n\nAll members may now send stickers freely.',
  footer4: 'Setting saved for this group',
  label4: 'Disable Again',
  label5: 'Re-enable',
  label6: 'Anti-Link Settings',
  body: 'Setting saved',
};

export default {
  name: 'antisticker',
  aliases: ['nosticker'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  cooldown: 3000,
  execute: async ({ m, sock, args, db, prefix }) => {
    const p         = prefix || '.';
    const groupData = db.getGroup(m.from);
    const sub       = args[0]?.toLowerCase();

    if (!sub || !['on', 'off', 'status'].includes(sub)) {
      const status = groupData.antisticker ? TEXT.onLabel : TEXT.offLabel;
      return await selectMenu(sock, m.from, {
        text:   fill(TEXT.text, { status }),
        footer: TEXT.footer,
      }, fill(TEXT.title, { status }), [
        { title: TEXT.title2, rows: [
          { id: `${p}antisticker on`,     title: TEXT.title3,  description: TEXT.rowDescription },
          { id: `${p}antisticker off`,    title: TEXT.title4, description: TEXT.rowDescription2 },
          { id: `${p}antisticker status`, title: TEXT.title5,       description: TEXT.rowDescription3 },
        ]},
        { title: TEXT.title6, rows: [
          { id: `${p}antilink`,  title: TEXT.title7,    description: TEXT.rowDescription4 },
          { id: `${p}groupinfo`, title: TEXT.title8,   description: TEXT.rowDescription5 },
        ]},
      ], [], { quoted: m });
    }

    if (sub === 'status') {
      const enabled = groupData.antisticker;
      const status  = enabled ? TEXT.onLabel2 : TEXT.offLabel2;
      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text:   fill(TEXT.text2, { status }),
        footer: enabled ? TEXT.footer2 : TEXT.footer3,
      }, [
        { label: enabled ? TEXT.label : TEXT.label2, cmd: `${p}antisticker ${enabled ? 'off' : 'on'}` },
        { label: TEXT.label3,                               cmd: `${p}groupinfo` },
      ], { title: TEXT.title9, body: status, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
    }

    const enable = sub === 'on';
    db.setGroup(m.from, { antisticker: enable });

    const resultText = enable
      ? TEXT.result
      : TEXT.result2;

    const thumbnailUrl = await getBrandThumbnail();
    return await actionCardWithAd(sock, m.from, {
      text:   resultText,
      footer: TEXT.footer4,
    }, [
      { label: enable ? TEXT.label4 : TEXT.label5, cmd: `${p}antisticker ${enable ? 'off' : 'on'}` },
      { label: TEXT.label6,                   cmd: `${p}antilink` },
      { label: TEXT.label3,                           cmd: `${p}groupinfo` },
    ], { title: TEXT.title9, body: TEXT.body, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
  },
};
