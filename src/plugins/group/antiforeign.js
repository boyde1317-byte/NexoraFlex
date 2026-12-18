import { selectMenu, actionCardWithAd, richTableCard } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Restrict joins to allowed country codes. Usage: .antiforeign on | allow <cc> | remove <cc> | list',
  usage: 'Usage: `{prefix}antiforeign {sub} <country code>` — e.g. `{prefix}antiforeign {sub} 233`',
  already: 'Country code +{cc} is already allowed.',
  message: 'Country code +{cc} is not on the allow list.',
  result: '🌍 *Country code +{cc} is now ALLOWED*\n\nNumbers starting with +{cc} may join this group.',
  result2: '🌍 *Country code +{cc} is now BLOCKED*\n\nNumbers starting with +{cc} will be removed on join.',
  text: '{resultText}\n\n_Allowed codes: +{value}_',
  label: 'Disable Protection',
  label2: 'Enable Protection',
  label3: 'Allowed Codes',
  title: 'ANTI-FOREIGN',
  body: 'Code allowed',
  body2: 'Code blocked',
  title2: '🌍 ALLOWED COUNTRY CODES',
  message2: 'Code',
  message3: 'Region',
  message4: 'Ghana 🇬🇭',
  message5: 'Nigeria 🇳🇬',
  message6: 'UK 🇬🇧',
  message7: 'USA/Canada 🇺🇸',
  footer: 'Protection is ON',
  footer2: 'Protection is OFF',
  onLabel2: '✅ ON',
  offLabel2: '❌ OFF',
  text2: '🌍 *ANTI-FOREIGN (JOIN FILTER)*\n\nStatus: *{on}*\nAllowed codes: *+{value}*\n\nNumbers from other countries are removed on join.',
  footer3: 'Filters new joins by country code',
  title3: '⚙️ Anti-Foreign Settings ({on})',
  title4: 'Filter Control',
  title5: '✅ Enable Filter',
  rowDescription: 'Remove disallowed country codes on join',
  title6: '❌ Disable Filter',
  rowDescription2: 'Anyone may join',
  title7: '📊 Check Status',
  rowDescription3: 'Show current filter state',
  title8: '📜 Allowed Codes',
  rowDescription4: 'View the country-code allow list',
  title9: 'Manage Codes',
  title10: '➕ Allow a Code',
  rowDescription5: 'Use: {prefix}antiforeign allow <cc>',
  title11: '➖ Remove a Code',
  rowDescription6: 'Use: {prefix}antiforeign remove <cc>',
  text3: '🌍 *ANTI-FOREIGN STATUS*\n\nJoin filter: *{value}*\nAllowed codes: *+{value2}*',
  footer4: 'Disallowed country codes are removed on join.',
  footer5: 'Anyone may join.',
  label4: 'Disable Now',
  label5: 'Enable Now',
  body3: 'Enabled',
  body4: 'Disabled',
  result3: '🔒 *Anti-foreign join filter ENABLED*\n\nOnly numbers starting with +{value} may join. Everyone else is removed on arrival (the bot\'s own numbers are exempt).',
  result4: '🔓 *Anti-foreign join filter DISABLED*\n\nAnyone may join this group.',
  footer6: 'Setting saved for this group',
  label6: 'Disable Again',
  label7: 'Re-enable',
  body5: 'Setting saved',
  protectionIsOn: 'Protection is ON',
  protectionIsOff: '⚠️ Protection is OFF — turn it on with {prefix}antiforeign on',
  onLabel: '✅ Enabled',
  offLabel: '❌ Disabled',
};

const DEFAULT_ALLOW = ['233']; // Ghana — change per group as needed
const getAllow = (groupData) =>
  (Array.isArray(groupData.antiforeign?.allow) ? groupData.antiforeign.allow : DEFAULT_ALLOW);

export default {
  name: 'antiforeign',
  aliases: ['localonly'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  cooldown: 3000,
  execute: async ({ m, sock, args, db, prefix }) => {
    const p          = prefix || '.';
    const groupData  = db.getGroup(m.from);
    const sub        = args[0]?.toLowerCase();

    if (sub === 'allow' || sub === 'remove') {
      const cc = args[1]?.replace(/[^0-9]/g, '');
      if (!cc) {
        return await m.reply.warn(fill(TEXT.usage, { prefix: p, sub }));
      }
      const allow    = getAllow(groupData);
      const exists    = allow.includes(cc);
      const nextAllow = sub === 'allow'
        ? (exists ? allow : [...allow, cc])
        : allow.filter((c) => c !== cc);

      if (sub === 'allow' && exists) {
        return await m.reply.warn(fill(TEXT.already, { cc }));
      }
      if (sub === 'remove' && !exists) {
        return await m.reply.warn(fill(TEXT.message, { cc }));
      }

      const on = groupData.antiforeign?.on ?? false;
      db.setGroup(m.from, { antiforeign: { on, allow: nextAllow } });

      const resultText = sub === 'allow'
        ? fill(TEXT.result, { cc })
        : fill(TEXT.result2, { cc });

      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text:   fill(TEXT.text, { resultText, value: nextAllow.join(', +') }),
        footer: on ? TEXT.protectionIsOn : fill(TEXT.protectionIsOff, { prefix: p }),
      }, [
        { label: on ? TEXT.label : TEXT.label2, cmd: `${p}antiforeign ${on ? 'off' : 'on'}` },
        { label: TEXT.label3,                                     cmd: `${p}antiforeign list` },
      ], { title: TEXT.title, body: sub === 'allow' ? TEXT.body : TEXT.body2, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
    }

    if (sub === 'list') {
      const allow = getAllow(groupData);
      return await richTableCard(sock, m.from, {
        title: TEXT.title2,
        headers: ['#', TEXT.message2, TEXT.message3],
        rows: allow.map((cc, i) => [String(i + 1), `+${cc}`, { 233: TEXT.message4, 234: TEXT.message5, 44: TEXT.message6, 1: TEXT.message7 }[cc] || '—']),
        footer: groupData.antiforeign?.on ? TEXT.footer : TEXT.footer2,
      }, { quoted: m });
    }

    if (!sub || !['on', 'off', 'status'].includes(sub)) {
      const on    = groupData.antiforeign?.on ? TEXT.onLabel2 : TEXT.offLabel2;
      const allow = getAllow(groupData);
      return await selectMenu(sock, m.from, {
        text: fill(TEXT.text2, { on, value: allow.join(', +') }),
        footer: TEXT.footer3,
      }, fill(TEXT.title3, { on }), [
        { title: TEXT.title4, rows: [
          { id: `${p}antiforeign on`,     title: TEXT.title5,  description: TEXT.rowDescription },
          { id: `${p}antiforeign off`,    title: TEXT.title6, description: TEXT.rowDescription2 },
          { id: `${p}antiforeign status`, title: TEXT.title7,   description: TEXT.rowDescription3 },
          { id: `${p}antiforeign list`,   title: TEXT.title8, description: TEXT.rowDescription4 },
        ]},
        { title: TEXT.title9, rows: [
          { id: `${p}antiforeign allow `,  title: TEXT.title10, description: fill(TEXT.rowDescription5, { prefix: p }) },
          { id: `${p}antiforeign remove `, title: TEXT.title11, description: fill(TEXT.rowDescription6, { prefix: p }) },
        ]},
      ], [], { quoted: m });
    }

    if (sub === 'status') {
      const on    = groupData.antiforeign?.on;
      const allow = getAllow(groupData);
      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text:   fill(TEXT.text3, { value: on ? TEXT.onLabel : TEXT.offLabel, value2: allow.join(', +') }),
        footer: on ? TEXT.footer4 : TEXT.footer5,
      }, [
        { label: on ? TEXT.label4 : TEXT.label5, cmd: `${p}antiforeign ${on ? 'off' : 'on'}` },
        { label: TEXT.label3,                       cmd: `${p}antiforeign list` },
      ], { title: TEXT.title, body: on ? TEXT.body3 : TEXT.body4, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
    }

    const enable  = sub === 'on';
    const allow   = getAllow(groupData);
    db.setGroup(m.from, { antiforeign: { on: enable, allow } });

    const resultText = enable
      ? fill(TEXT.result3, { value: allow.join(', +') })
      : TEXT.result4;

    const thumbnailUrl = await getBrandThumbnail();
    return await actionCardWithAd(sock, m.from, {
      text:   resultText,
      footer: TEXT.footer6,
    }, [
      { label: enable ? TEXT.label6 : TEXT.label7, cmd: `${p}antiforeign ${enable ? 'off' : 'on'}` },
      { label: TEXT.label3,                          cmd: `${p}antiforeign list` },
    ], { title: TEXT.title, body: TEXT.body5, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
  },
};
