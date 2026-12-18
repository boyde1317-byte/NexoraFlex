import { resolveDisplayIdentity } from '../../lib/identity.js';
import { richTableCard, mixedCard } from '../../lib/interactiveKit.js';
import { getDeviceInfo, lastSeenAgo } from '../../lib/deviceCache.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Device info check: linked-device index, sender-key, business name, about & more. Usage: .device [@user | reply | number]',
  message: '{s}s ago',
  message2: '{value}m ago',
  message3: '{value}h ago',
  message4: '{value}d ago',
  message5: 'hidden account',
  message6: 'Owner (superadmin)',
  message7: 'Admin',
  message8: 'Member',
  message9: 'Not in this group',
  message10: 'sends from linked device #{deviceIndex}, not the primary phone',
  empty: 'no sender-key encryption observed yet',
  empty2: 'no message from this account observed since the bot booted',
  empty3: 'no profile picture',
  message11: 'not registered on WhatsApp',
  message12: '👤 Name',
  message13: '📱 Number',
  message14: 'hidden (LID)',
  message15: '✅ On WhatsApp',
  failed: 'unknown (lookup failed)',
  empty4: 'NO — not registered',
  message16: '🏪 Business',
  message17: 'not a verified business',
  message18: '💬 About',
  message19: 'not set',
  message20: '🖼️ Picture',
  message21: 'NOT SET',
  message22: '🏅 Group role',
  message23: '📟 Device index',
  message24: 'not observed',
  message25: '🔐 Sender-key',
  message26: 'yes (modern app session)',
  message27: 'not observed yet',
  message28: '🆔 Last msg id',
  message29: '📡 Last type',
  message30: '🕒 Last seen',
  title: '📟 DEVICE INFO — {displayTitle}',
  message31: 'Field',
  message32: 'Value',
  footer: '✅ nothing unusual observed',
  text: '📟 *Profile picture of {displayTitle}*\n\nTap to open in full size.',
  footer2: '{botName} • Device Info',
  label: '🖼️ Open Picture',
  label2: '💬 Open Chat',
  label3: '📋 Copy Number',
  primaryPhone: '(primary phone)',
  linkedDevice: '(linked device)',
};

const withTimeout = (p, ms = 8000) => Promise.race([p, new Promise((r) => setTimeout(r, ms, null))]);
const fmtAgo = (ms) => {
  if (ms === null) return '—';
  const s = Math.floor(ms / 1000);
  if (s < 60) return fill(TEXT.message, { s });
  if (s < 3600) return fill(TEXT.message2, { value: Math.floor(s / 60) });
  if (s < 86400) return fill(TEXT.message3, { value: Math.floor(s / 3600) });
  return fill(TEXT.message4, { value: Math.floor(s / 86400) });
};

export default {
  name: 'device',
  aliases: ['devinfo', 'deviceinfo'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';

    let target = m.msg?.contextInfo?.mentionedJid?.[0]
      || m.quoted?.sender
      || null;
    let rawNum = args[0]?.replace(/[^0-9]/g, '');
    if (!target && rawNum && rawNum.length >= 7) target = `${rawNum}@s.whatsapp.net`;
    if (!target) target = m.sender;

    // LID targets aren't dialable — resolve to a real phone when possible
    let num = null;
    const devId = await resolveDisplayIdentity(sock, target, m.isGroup ? m.from : null);
    const displayLabel = devId.number ? '+' + devId.number : devId.label;
    const displayTitle = devId.number ? '+' + devId.number : TEXT.message5;
    if (String(target).endsWith('@lid')) {
      num = devId.number || null;
    } else {
      num = target.split('@')[0].split(':')[0];
    }
    const norm = num ? `${num}@s.whatsapp.net` : null;

    const dev = getDeviceInfo(norm) || getDeviceInfo(target);

    const [waInfo, status, pfp, meta] = await Promise.all([
      withTimeout(norm ? sock.onWhatsApp?.(norm).catch(() => null) : Promise.resolve(null)).then((r) => r?.[0] || null),
      withTimeout(norm ? sock.fetchStatus?.(norm).catch(() => null) : Promise.resolve(null)),
      withTimeout(norm ? sock.profilePictureUrl?.(norm, 'url').catch(() => null) : Promise.resolve(null)),
      m.isGroup ? m.getGroupMetadata().catch(() => null) : Promise.resolve(null),
    ]);

    const exists   = waInfo ? (Array.isArray(waInfo) ? waInfo : [waInfo])[0]?.exists : null;
    const bizName  = waInfo?.verifiedName || waInfo?.verifiedBizName || '';
    const about    = status?.status?.status?.toString().trim() || status?.status?.toString().trim() || '';
    const part     = meta?.participants?.find((x) => (x.id || '').split(':')[0] === (num || (String(target).split(':')[0])));
    const role     = part ? (part.admin ? (part.admin === 'superadmin' ? TEXT.message6 : TEXT.message7) : TEXT.message8) : (m.isGroup ? TEXT.message9 : '—');

    const hints = [];
    if (dev) {
      if (dev.deviceIndex !== null && dev.deviceIndex > 0) {
        hints.push(fill(TEXT.message10, { deviceIndex: dev.deviceIndex }));
      }
      if (!dev.hasSenderKey && dev.hasDeviceListMeta === false) {
        hints.push(TEXT.empty);
      }
    } else {
      hints.push(TEXT.empty2);
    }
    if (!pfp) hints.push(TEXT.empty3);
    if (exists === false) hints.push(TEXT.message11);

    const rows = [
      [TEXT.message12,        dev?.pushName || m.pushName || '—'],
      [TEXT.message13,      devId.number ? `+${devId.number}` : TEXT.message14],
      [TEXT.message15,  exists === null ? TEXT.failed : (exists ? 'yes' : TEXT.empty4)],
      [TEXT.message16,    bizName || TEXT.message17],
      [TEXT.message18,       about ? about.slice(0, 60) : TEXT.message19],
      [TEXT.message20,    pfp ? 'set' : TEXT.message21],
      [TEXT.message22,  role],
      [TEXT.message23, dev ? (dev.deviceIndex === null ? TEXT.message24 : `#${dev.deviceIndex} ${dev.deviceIndex === 0 ? TEXT.primaryPhone : TEXT.linkedDevice}`) : TEXT.message24],
      [TEXT.message25,  dev ? (dev.hasSenderKey ? TEXT.message26 : TEXT.message27) : '—'],
      [TEXT.message28, dev ? `${dev.msgIdPrefix}…` : '—'],
      [TEXT.message29,   dev?.lastType || '—'],
      [TEXT.message30,   fmtAgo((norm && lastSeenAgo(norm)) ?? lastSeenAgo(target))],
    ];

    await richTableCard(sock, m.from, {
      title: fill(TEXT.title, { displayTitle }),
      headers: [TEXT.message31, TEXT.message32],
      rows,
      footer: hints.length ? `⚠️ ${hints.join('; ')}` : TEXT.footer,
    }, { quoted: m });

    if (pfp) {
      await mixedCard(sock, m.from, {
        text: fill(TEXT.text, { displayTitle }),
        footer: fill(TEXT.footer2, { botName: brand.name }),
      }, [
        { kind: 'url',  label: TEXT.label, value: pfp },
        { kind: 'url',  label: TEXT.label2,      value: `https://wa.me/${num}` },
        { kind: 'copy', label: TEXT.label3,   value: num ? `+${num}` : 'hidden (LID)' },
      ], { quoted: m });
    }
  },
};
