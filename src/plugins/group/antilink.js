import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { selectMenu, actionCardWithAd } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Toggle anti-link protection. Non-admin links are auto-deleted and warned.',
  onLabel: '✅ ON',
  offLabel: '❌ OFF',
  text: '🛡️ *ANTI-LINK PROTECTION*\n\nCurrent status: *{status}*\n\nSelect an action from the list below:',
  footer: 'Protects against unauthorized link sharing',
  title: '⚙️ Anti-Link Settings ({status})',
  title2: 'Protection Control',
  title3: '✅ Enable Protection',
  rowDescription: 'Delete links from non-admins + warn sender',
  title4: '❌ Disable Protection',
  rowDescription2: 'Allow all members to send links',
  title5: '📊 Check Status',
  rowDescription3: 'Show current protection state',
  title6: 'Related Settings',
  title7: '📋 Group Info',
  rowDescription4: 'View group details and stats',
  title8: '📢 Announce Rule',
  rowDescription5: 'Notify all members of this rule',
  onLabel2: '✅ Enabled',
  offLabel2: '❌ Disabled',
  text2: '🛡️ *ANTI-LINK STATUS*\n\nAnti-link protection is currently *{status}* in this group.',
  footer2: 'Non-admin links are being blocked.',
  footer3: 'All members can share links freely.',
  label: 'Disable Now',
  label2: 'Enable Now',
  label3: 'Group Info',
  label4: 'Announce to Group',
  title9: 'ANTI-LINK',
  result: '🔒 *Anti-link protection ENABLED*\n\nLinks sent by non-admins will be deleted and the sender warned.',
  result2: '🔓 *Anti-link protection DISABLED*\n\nAll members may now share links freely.',
  footer4: 'Setting saved for this group',
  label5: 'Disable Again',
  label6: 'Re-enable',
  body: 'Setting saved',
  text3: '⚠️ {user}, links are not allowed in this group.\n\n🚨 *Warning {warnings}/{maxWarns}*{value}',
  text4: '🚫 {user} has been removed after {maxWarns} link warnings.',
  inviteNote: '\n\n_Invite links are strictly prohibited._',
};

const LINK_RE       = /(?:https?:\/\/|www\.)|(?:chat\.whatsapp\.com\/\S+)|(?:t\.me\/\S+)|(?:bit\.ly\/\S+)/i;
const WA_INVITE_RE  = /chat\.whatsapp\.com\/[A-Za-z0-9]+/i;

export default {
  name: 'antilink',
  aliases: ['antilinks', 'nolink'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  cooldown: 3000,
  execute: async ({ m, sock, args, db, prefix }) => {
    const p         = prefix || '.';
    const groupData = db.getGroup(m.from);
    const sub       = args[0]?.toLowerCase();

    if (!sub || !['on', 'off', 'status'].includes(sub)) {
      const status = groupData.antilink ? TEXT.onLabel : TEXT.offLabel;
      return await selectMenu(sock, m.from, {
        text:   fill(TEXT.text, { status }),
        footer: TEXT.footer,
      }, fill(TEXT.title, { status }), [
        { title: TEXT.title2, rows: [
          { id: `${p}antilink on`,     title: TEXT.title3,  description: TEXT.rowDescription },
          { id: `${p}antilink off`,    title: TEXT.title4, description: TEXT.rowDescription2 },
          { id: `${p}antilink status`, title: TEXT.title5,       description: TEXT.rowDescription3 },
        ]},
        { title: TEXT.title6, rows: [
          { id: `${p}groupinfo`,       title: TEXT.title7,    description: TEXT.rowDescription4 },
          { id: `${p}tagall`,          title: TEXT.title8, description: TEXT.rowDescription5 },
        ]},
      ], [], { quoted: m });
    }

    if (sub === 'status') {
      const enabled = groupData.antilink;
      const status  = enabled ? TEXT.onLabel2 : TEXT.offLabel2;
      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text:   fill(TEXT.text2, { status }),
        footer: enabled ? TEXT.footer2 : TEXT.footer3,
      }, [
        { label: enabled ? TEXT.label : TEXT.label2, cmd: `${p}antilink ${enabled ? 'off' : 'on'}` },
        { label: TEXT.label3,                                   cmd: `${p}groupinfo` },
        { label: TEXT.label4,                            cmd: `${p}tagall Anti-link protection is ${enabled ? 'ON' : 'OFF'}` },
      ], {
        title: TEXT.title9,
        body:  status,
        thumbnailUrl,
        originalImageUrl: thumbnailUrl,
      }, { quoted: m });
    }

    const enable = sub === 'on';
    db.setGroup(m.from, { antilink: enable });

    const resultText = enable
      ? TEXT.result
      : TEXT.result2;

    const thumbnailUrl = await getBrandThumbnail();
    return await actionCardWithAd(sock, m.from, {
      text:   resultText,
      footer: TEXT.footer4,
    }, [
      { label: enable ? TEXT.label5   : TEXT.label6,    cmd: `${p}antilink ${enable ? 'off' : 'on'}` },
      { label: TEXT.label4,                              cmd: `${p}tagall Anti-link is now ${enable ? 'ON' : 'OFF'}` },
      { label: TEXT.label3,                                    cmd: `${p}groupinfo` },
    ], {
      title: TEXT.title9,
      body:  TEXT.body,
      thumbnailUrl,
      originalImageUrl: thumbnailUrl,
    }, { quoted: m });
  },

  onMessage: async ({ sock, m, db }) => {
    if (!m.isGroup) return;
    const groupData = db.getGroup(m.from);
    if (!groupData.antilink) return;

    const body = m.body || '';
    if (!LINK_RE.test(body)) return;

    const isAdmin = await m.isAdmin();
    if (isAdmin) return;

    try {
      await sock.sendMessage(m.from, { delete: m.key });
    } catch (_) {}

    const userData   = db.getUser(m.sender);
    const warnings   = (userData.warnings ?? 0) + 1;
    const isWaInvite = WA_INVITE_RE.test(body);
    db.setUser(m.sender, { warnings });

    await sock.sendMessage(m.from, {
      text: fill(TEXT.text3, { user: (await mentionChip(sock, m.sender, m.from)).label, warnings, value: isWaInvite ? TEXT.inviteNote : '', maxWarns: 3 }),
      mentions: [m.sender],
    });

    if (warnings >= 3) {
      try {
        await sock.groupParticipantsUpdate(m.from, [m.sender], 'remove');
        db.setUser(m.sender, { warnings: 0 });
        await sock.sendMessage(m.from, { text: fill(TEXT.text4, { user: (await mentionChip(sock, m.sender, m.from)).label, maxWarns: 3 }), mentions: [m.sender] });
      } catch (_) {}
    }
  },
};
