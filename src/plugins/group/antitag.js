import { selectMenu, actionCardWithAd } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Toggle protection against mass-mention ("tag everyone") spam by non-admins.',
  onLabel: '✅ ON',
  offLabel: '❌ OFF',
  text: '🏷️ *ANTI-TAG PROTECTION*\n\nCurrent status: *{status}*\n\nSelect an action from the list below:',
  footer: 'Blocks mass-mentions of {MASS_MENTION_THRESHOLD}+ members by non-admins',
  title: '⚙️ Anti-Tag Settings ({status})',
  title2: 'Protection Control',
  title3: '✅ Enable Protection',
  rowDescription: 'Delete + warn mass-mentions of {MASS_MENTION_THRESHOLD}+ members',
  title4: '❌ Disable Protection',
  rowDescription2: 'Allow all members to mention freely',
  title5: '📊 Check Status',
  rowDescription3: 'Show current protection state',
  title6: 'Related Settings',
  title7: '🛡️ Anti-Link',
  rowDescription4: 'Toggle link protection',
  title8: '📋 Group Info',
  rowDescription5: 'View group details and stats',
  onLabel2: '✅ Enabled',
  offLabel2: '❌ Disabled',
  text2: '🏷️ *ANTI-TAG STATUS*\n\nAnti-tag protection is currently *{status}* in this group.',
  footer2: 'Mass-mentions of {MASS_MENTION_THRESHOLD}+ members are being blocked.',
  footer3: 'All members can mention freely.',
  label: 'Disable Now',
  label2: 'Enable Now',
  label3: '🛡️ Anti-Link Settings',
  title9: '🏷️ ANTI-TAG',
  result: '🏷️ *Anti-tag protection ENABLED*\n\nNon-admins mentioning {MASS_MENTION_THRESHOLD}+ members at once will have the message deleted and be warned.',
  result2: '🏷️ *Anti-tag protection DISABLED*\n\nAll members may mention freely.',
  footer4: 'Setting saved for this group',
  label4: '❌ Disable Again',
  label5: '✅ Re-enable',
  body: 'Setting saved',
};

export const MASS_MENTION_THRESHOLD = 5;

export default {
  name: 'antitag',
  aliases: ['antimention', 'notag'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  cooldown: 3000,
  execute: async ({ m, sock, args, db, prefix }) => {
    const p          = prefix || '.';
    const groupData  = db.getGroup(m.from);
    const sub        = args[0]?.toLowerCase();

    if (!sub || !['on', 'off', 'status'].includes(sub)) {
      const status = groupData.antitag ? TEXT.onLabel : TEXT.offLabel;
      return await selectMenu(sock, m.from, {
        text:   fill(TEXT.text, { status }),
        footer: fill(TEXT.footer, { MASS_MENTION_THRESHOLD }),
      }, fill(TEXT.title, { status }), [
        { title: TEXT.title2, rows: [
          { id: `${p}antitag on`,     title: TEXT.title3,  description: fill(TEXT.rowDescription, { MASS_MENTION_THRESHOLD }) },
          { id: `${p}antitag off`,    title: TEXT.title4, description: TEXT.rowDescription2 },
          { id: `${p}antitag status`, title: TEXT.title5,       description: TEXT.rowDescription3 },
        ]},
        { title: TEXT.title6, rows: [
          { id: `${p}antilink`,      title: TEXT.title7,    description: TEXT.rowDescription4 },
          { id: `${p}groupinfo`,     title: TEXT.title8,    description: TEXT.rowDescription5 },
        ]},
      ], [], { quoted: m });
    }

    if (sub === 'status') {
      const enabled = groupData.antitag;
      const status  = enabled ? TEXT.onLabel2 : TEXT.offLabel2;
      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text:   fill(TEXT.text2, { status }),
        footer: enabled ? fill(TEXT.footer2, { MASS_MENTION_THRESHOLD }) : TEXT.footer3,
      }, [
        { label: enabled ? TEXT.label : TEXT.label2, cmd: `${p}antitag ${enabled ? 'off' : 'on'}` },
        { label: TEXT.label3,                      cmd: `${p}antilink` },
        { label: TEXT.title8,                               cmd: `${p}groupinfo` },
      ], {
        title: TEXT.title9,
        body:  status,
        thumbnailUrl,
        originalImageUrl: thumbnailUrl,
      }, { quoted: m });
    }

    const enable = sub === 'on';
    db.setGroup(m.from, { antitag: enable });

    const resultText = enable
      ? fill(TEXT.result, { MASS_MENTION_THRESHOLD })
      : TEXT.result2;

    const thumbnailUrl = await getBrandThumbnail();
    return await actionCardWithAd(sock, m.from, {
      text:   resultText,
      footer: TEXT.footer4,
    }, [
      { label: enable ? TEXT.label4 : TEXT.label5, cmd: `${p}antitag ${enable ? 'off' : 'on'}` },
      { label: TEXT.label3,                      cmd: `${p}antilink` },
      { label: TEXT.title8,                               cmd: `${p}groupinfo` },
    ], {
      title: TEXT.title9,
      body:  TEXT.body,
      thumbnailUrl,
      originalImageUrl: thumbnailUrl,
    }, { quoted: m });
  },
};
