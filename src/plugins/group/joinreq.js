import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { actionCardWithAd } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Manage pending join requests. Usage: .joinreq list | approve @user|all | reject @user|all | gate on/off',
  usage: 'Usage: `{prefix}joinreq gate on|off` — controls whether new joiners need admin approval.',
  message: 'I need to be a group *admin* to change the join-approval gate.',
  text: '🚪 *JOIN GATE {mode}*\n\n{mode2}',
  footer: '© {botName} by {creator}',
  label: 'View Requests',
  label2: 'Disable Gate',
  label3: 'Enable Gate',
  title: 'JOIN REQUESTS',
  body: 'Gate setting',
  failed: 'Could not change the join gate: {error}',
  message2: 'I need to be a group *admin* to approve or reject join requests.',
  empty: 'No pending join requests right now. ✨',
  message3: 'That number isn\'t in the pending queue. Use `{prefix}joinreq list` to see requests.',
  message4: '{value} *{value2}D {length} REQUEST{value3}*',
  failed2: '⚠️ {length} could not be processed (already handled or not pending).',
  label4: 'View Remaining',
  body2: '{action} queue',
  failed3: '{action} failed: {error}',
  text2: '📋 *JOIN REQUEST QUEUE*\n\nEmpty — nobody is waiting for approval.{value}',
  body3: 'Queue empty',
  text3: '📋 *JOIN REQUEST QUEUE* — *{length}* waiting\n\n{rows}{value}{value2}',
  label5: '✅ Approve All',
  label6: '🚫 Reject All',
  label7: 'Toggle Gate',
  body4: '{length} pending',
  note: 'New members now need admin approval before joining. Pending requests appear in `{prefix}joinreq list`.',
  note2: 'New members can join directly again — no approval needed.',
  note3: '\n\n⚠️ The join gate is *off*: members join directly without approval.',
  note4: '\n… and {value} more',
  note5: '\n\n⚠️ Gate is *off* — approve anyway to let them in now.',
};

const bare = (jid) => String(jid).split('@')[0].split(':')[0];

const asJid = (x) => {
  if (!x) return null;
  if (String(x).includes('@')) return `${bare(x)}@s.whatsapp.net`;
  const digits = String(x).replace(/[^0-9]/g, '');
  return digits ? `${digits}@s.whatsapp.net` : null;
};

export default {
  name: 'joinreq',
  aliases: ['joinrequests', 'jreq', 'jr', 'pending'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  cooldown: 4000,
  execute: async ({ m, sock, args, prefix }) => {
    const p   = prefix || '.';
    const sub = args[0]?.toLowerCase() || 'list';

    const getRequests = async () => {
      try {
        const rows = await sock.groupRequestParticipantsList(m.from);
        return Array.isArray(rows) ? rows : [];
      } catch (_) { return []; }
    };

    if (sub === 'gate') {
      const mode = args[1]?.toLowerCase();
      if (mode !== 'on' && mode !== 'off') {
        return await m.reply.warn(fill(TEXT.usage, { prefix: p }));
      }
      if (!(await m.isBotAdmin())) {
        return await m.reply.warn(TEXT.message);
      }
      try {
        await sock.groupJoinApprovalMode(m.from, mode);
        return await actionCardWithAd(sock, m.from, {
          text: fill(TEXT.text, { mode: mode === 'on' ? 'ENABLED' : 'DISABLED', mode2: mode === 'on'
            ? fill(TEXT.note, { prefix: p })
            : TEXT.note2 }),
          footer: fill(TEXT.footer, { botName: brand.name, creator: brand.creator }),
        }, [
          { label: TEXT.label, cmd: `${p}joinreq list` },
          { label: mode === 'on' ? TEXT.label2 : TEXT.label3, cmd: `${p}joinreq gate ${mode === 'on' ? 'off' : 'on'}` },
        ], { title: TEXT.title, body: TEXT.body }, { quoted: m });
      } catch (err) {
        return await m.reply.error(fill(TEXT.failed, { error: err.message }));
      }
    }

    if (sub === 'approve' || sub === 'reject') {
      const action = sub;
      const who    = args[1]?.toLowerCase();

      if (!(await m.isBotAdmin())) {
        return await m.reply.warn(TEXT.message2);
      }

      const requests = await getRequests();
      if (!requests.length) {
        return await m.reply.info(TEXT.empty, TEXT.title);
      }

      let targets = [];
      if (!who || who === 'all') {
        targets = requests.map((r) => r.jid).filter(Boolean);
      } else {
        const wanted  = asJid(m.msg?.contextInfo?.mentionedJid?.[0] || who);
        const matched = requests.find((r) => bare(r.jid) === bare(wanted));
        if (!matched) {
          return await m.reply.warn(fill(TEXT.message3, { prefix: p }));
        }
        targets = [matched.jid];
      }

      try {
        const results = await sock.groupRequestParticipantsUpdate(m.from, targets, action);
        const ok   = (results || []).filter((r) => !r.status || String(r.status) === '200');
        const fail = (results || []).filter((r) => String(r.status) !== '200');
        await m.react(action === 'approve' ? '✅' : '🚫');

        const lines = [
          fill(TEXT.message4, { value: action === 'approve' ? '✅' : '🚫', value2: action.toUpperCase(), length: ok.length, value3: ok.length !== 1 ? 'S' : '' }),
          '',
          ...(await Promise.all(ok.slice(0, 15).map(async (r) => { const id = await resolveDisplayIdentity(sock, r.jid, m.from); return `• ${id.number ? '+' + id.number : id.label}`; }))),
          ...(ok.length > 15 ? [`… and ${ok.length - 15} more`] : []),
          ...(fail.length ? ['', fill(TEXT.failed2, { length: fail.length })] : []),
        ];

        return await actionCardWithAd(sock, m.from, {
          text: lines.join('\n'),
          footer: fill(TEXT.footer, { botName: brand.name, creator: brand.creator }),
        }, [
          { label: TEXT.label4, cmd: `${p}joinreq list` },
        ], { title: TEXT.title, body: fill(TEXT.body2, { action }) }, { quoted: m });
      } catch (err) {
        return await m.reply.error(fill(TEXT.failed3, { action, error: err.message }));
      }
    }

    const requests = await getRequests();
    let gateOn = null;
    try {
      const meta = await m.getGroupMetadata();
      gateOn = meta?.joinApprovalMode ?? null;
    } catch (_) { /* metadata unavailable — skip the gate line */ }

    if (!requests.length) {
      return await actionCardWithAd(sock, m.from, {
        text: fill(TEXT.text2, { value: gateOn === false ? TEXT.note3 : '' }),
        footer: fill(TEXT.footer, { botName: brand.name, creator: brand.creator }),
      }, [
        { label: TEXT.label3, cmd: `${p}joinreq gate on` },
      ], { title: TEXT.title, body: TEXT.body3 }, { quoted: m });
    }

    const rows = await Promise.all(requests.map(async (r) => {
      const id = await resolveDisplayIdentity(sock, r.jid, m.from);
      return [
        id.number ? '+' + id.number : id.label,
        (r.name || r.pushName || '-').slice(0, 24),
        (r.method || r.addMethod || '-').replace(/_/g, ' ').slice(0, 16),
      ];
    }));

    return await actionCardWithAd(sock, m.from, {
      text: fill(TEXT.text3, { length: requests.length, rows: rows.slice(0, 12).map((r) => `• ${r[0]}${r[1] !== '-' ? ` — ${r[1]}` : ''}`).join('\n'), value: requests.length > 12 ? fill(TEXT.note4, { value: requests.length - 12 }) : '', value2: gateOn === false ? TEXT.note5 : '' }),
      footer: fill(TEXT.footer, { botName: brand.name, creator: brand.creator }),
    }, [
      { label: TEXT.label5,  cmd: `${p}joinreq approve all` },
      { label: TEXT.label6,   cmd: `${p}joinreq reject all` },
      { label: TEXT.label7,     cmd: `${p}joinreq gate ${gateOn === false ? 'on' : 'off'}` },
    ], { title: TEXT.title, body: fill(TEXT.body4, { length: requests.length }) }, { quoted: m });
  },
};
