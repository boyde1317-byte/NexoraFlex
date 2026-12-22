import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { selectMenu, actionCardWithAd, richTableCard } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { isBotName } from '../../lib/guard.js';
import { getLinkedBotPhones } from '../../core/sessionManager.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'STRONG anti-bot: join gate + name strikes + menu-wall deletion. Usage: .antibot on | scan | whitelist @user',
  usage: 'Usage: `{prefix}antibot {sub} @user` (mention or reply to them).',
  already: '{user} is already whitelisted.',
  message: '{user} is not on the antibot whitelist.',
  result: '✅ *{user} is now EXEMPT from anti-bot enforcement.*\n\nThey will never be flagged as a bot in this group.',
  result2: '⚠️ *{user} is no longer whitelisted.*\n\nAnti-bot scoring applies to them again.',
  label: 'View Whitelist',
  label2: 'Disable Protection',
  label3: 'Enable Protection',
  title: 'ANTI-BOT',
  body: 'Whitelisted',
  body2: 'Unwhitelisted',
  empty: 'No antibot whitelist yet. Add someone with `{prefix}antibot whitelist @user`.',
  title2: '✅ ANTI-BOT WHITELIST',
  message2: 'Member',
  footer: 'Protection is ON',
  footer2: 'Protection is OFF',
  text: '🔍 *ANTI-BOT SCAN COMPLETE*\n\nScanned *{length}* members — no bot accounts found. ✨',
  footer3: 'Protection is ON — the gate stays shut.',
  footer4: 'Protection is OFF — enable it to keep bots out.',
  body3: 'Clean group',
  title3: '🤖 BOT ACCOUNTS FOUND ({length})',
  message3: 'Number',
  message4: 'Bot name',
  footer5: 'Remove them with the kick command, or whitelist any that are wanted',
  onLabel2: '✅ ON',
  offLabel2: '❌ OFF',
  text2: '🤖 *ANTI-BOT PROTECTION*\n\nStatus: *{on}*\nWhitelisted: *{length}*\n\nThree layers: join gate (verified bot names removed on join), bot-style names and foreign-command streaks earn strikes, and bot menu walls are deleted on sight (no strike). Admins are exempt — whitelist a separate bot account an admin owns.',
  footer6: 'Keeps bot accounts out of the group',
  title4: '⚙️ Anti-Bot Settings ({on})',
  title5: 'Protection Control',
  title6: '✅ Enable Protection',
  rowDescription: 'Join gate + name/streak strikes + menu-wall deletion',
  title7: '❌ Disable Protection',
  rowDescription2: 'Bots may join and stay',
  title8: '📊 Check Status',
  rowDescription3: 'Show current protection state',
  title9: '🔍 Scan Members',
  rowDescription4: 'Audit current members for bot accounts',
  title10: 'Whitelist',
  title11: '➕ Whitelist a Member',
  rowDescription5: 'Use: {prefix}antibot whitelist @user',
  title12: '📜 View Whitelist',
  rowDescription6: 'Show exempted members',
  text3: '🤖 *ANTI-BOT STATUS*\n\nProtection: *{value}*\nWhitelisted members: *{length}*\n\n_Layers: join gate → name/streak strikes (shared 3-strike counter) → menu walls deleted. Admins exempt._',
  footer7: 'Bot accounts are detected and removed.',
  footer8: 'No bot filtering in place.',
  label4: 'Disable Now',
  label5: 'Enable Now',
  label6: 'Scan Members',
  body4: 'Enabled',
  body5: 'Disabled',
  result3: '🤖 *Anti-bot protection ENABLED — STRONG mode*\n\nLayer 1: verified bot names are turned away on join.\nLayer 2: bot-style names and foreign-command streaks earn strikes — 3 strikes = removal.\nLayer 3: bot menu walls (long decorated menu blocks) are deleted on sight, no strike.\n\nAdmins, the owner and whitelisted members are always exempt, so admins can use bots. Whitelist a separate bot account an admin owns.',
  result4: '🤖 *Anti-bot protection DISABLED*\n\nBot accounts may join and stay.',
  footer9: 'Setting saved for this group',
  label7: 'Disable Again',
  label8: 'Re-enable',
  label9: 'Group Info',
  body6: 'Setting saved',
  protectionIsOn: 'Protection is ON',
  protectionIsOff: '⚠️ Protection is OFF — {prefix}antibot on',
  onLabel: '✅ Enabled',
  offLabel: '❌ Disabled',
};

const getWhitelist = (groupData) =>
  (Array.isArray(groupData.antibot?.whitelist) ? groupData.antibot.whitelist : []);

export default {
  name: 'antibot',
  aliases: ['nobots'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  cooldown: 3000,
  execute: async ({ m, sock, args, db, prefix }) => {
    const p         = prefix || '.';
    const groupData  = db.getGroup(m.from);
    const sub        = args[0]?.toLowerCase();

    if (sub === 'whitelist' || sub === 'unwhitelist') {
      const target = m.msg?.contextInfo?.mentionedJid?.[0] || m.quoted?.sender
        || (args[1]?.replace(/[^0-9]/g, '') ? `${args[1].replace(/[^0-9]/g, '')}@s.whatsapp.net` : null);
      if (!target) {
        return await m.reply.warn(fill(TEXT.usage, { prefix: p, sub }));
      }
      const wl    = getWhitelist(groupData);
      const has    = wl.includes(target);
      const nextWl = sub === 'whitelist'
        ? (has ? wl : [...wl, target])
        : wl.filter((x) => x !== target);

      if (sub === 'whitelist' && has) {
        return await m.reply.warn(fill(TEXT.already, { user: (await mentionChip(sock, target, m.from)).label }), { mentions: [target] });
      }
      if (sub === 'unwhitelist' && !has) {
        return await m.reply.warn(fill(TEXT.message, { user: (await mentionChip(sock, target, m.from)).label }), { mentions: [target] });
      }

      const on = groupData.antibot?.on ?? false;
      db.setGroup(m.from, { antibot: { on, whitelist: nextWl } });

      const resultText = sub === 'whitelist'
        ? fill(TEXT.result, { user: (await mentionChip(sock, target, m.from)).label })
        : fill(TEXT.result2, { user: (await mentionChip(sock, target, m.from)).label });

      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text:   resultText,
        footer: on ? TEXT.protectionIsOn : fill(TEXT.protectionIsOff, { prefix: p }),
      }, [
        { label: TEXT.label, cmd: `${p}antibot list` },
        { label: on ? TEXT.label2 : TEXT.label3, cmd: `${p}antibot ${on ? 'off' : 'on'}` },
      ], { title: TEXT.title, body: sub === 'whitelist' ? TEXT.body : TEXT.body2, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m, mentions: [target] });
    }

    if (sub === 'list') {
      const wl = getWhitelist(groupData);
      if (!wl.length) {
        return await m.reply.info(fill(TEXT.empty, { prefix: p }));
      }
      return await richTableCard(sock, m.from, {
        title: TEXT.title2,
        headers: ['#', TEXT.message2],
        rows: await Promise.all(wl.map(async (j, i) => { const id = await resolveDisplayIdentity(sock, j, m.from); return [String(i + 1), id.number ? '+' + id.number : id.label]; })),
        footer: groupData.antibot?.on ? TEXT.footer : TEXT.footer2,
      }, { quoted: m });
    }

    if (sub === 'scan') {
      await m.react('🔍');
      const meta = await m.getGroupMetadata();
      const members = meta?.participants || [];
      const adminIds = new Set(members.filter((x) => x.admin).map((x) => x.id));
      // Never flag our own sessions — the main bot AND every paired
      // session are "bot-named" by definition but obviously wanted.
      const selfNums = new Set([
        sock.user?.id?.split('@')[0]?.split(':')[0],
        ...getLinkedBotPhones().map((x) => String(x).split('@')[0]),
      ].filter(Boolean));

      const suspects = [];
      for (const part of members) {
        const jid = part.id;
        const num = jid.split('@')[0].split(':')[0]; // strip the :N device suffix
        if (adminIds.has(jid) || selfNums.has(num)) continue;
        try {
          const [info] = await sock.onWhatsApp(jid);
          const vName  = info?.verifiedName || info?.verifiedBizName || '';
          if (vName && isBotName(vName)) suspects.push([num, vName]);
        } catch (_) { /* lookup failed — skip member */ }
      }

      if (!suspects.length) {
        return await actionCardWithAd(sock, m.from, {
          text:   fill(TEXT.text, { length: members.length }),
          footer: groupData.antibot?.on ? TEXT.footer3 : TEXT.footer4,
        }, [
          { label: groupData.antibot?.on ? TEXT.label2 : TEXT.label3, cmd: `${p}antibot ${groupData.antibot?.on ? 'off' : 'on'}` },
        ], { title: TEXT.title, body: TEXT.body3 }, { quoted: m });
      }

      return await richTableCard(sock, m.from, {
        title: fill(TEXT.title3, { length: suspects.length }),
        headers: [TEXT.message3, TEXT.message4],
        rows: suspects,
        footer: TEXT.footer5,
      }, { quoted: m });
    }

    if (!sub || !['on', 'off', 'status'].includes(sub)) {
      const on = groupData.antibot?.on ? TEXT.onLabel2 : TEXT.offLabel2;
      const wl = getWhitelist(groupData);
      return await selectMenu(sock, m.from, {
        text: fill(TEXT.text2, { on, length: wl.length }),
        footer: TEXT.footer6,
      }, fill(TEXT.title4, { on }), [
        { title: TEXT.title5, rows: [
          { id: `${p}antibot on`,     title: TEXT.title6,  description: TEXT.rowDescription },
          { id: `${p}antibot off`,    title: TEXT.title7, description: TEXT.rowDescription2 },
          { id: `${p}antibot status`, title: TEXT.title8,       description: TEXT.rowDescription3 },
          { id: `${p}antibot scan`,   title: TEXT.title9,     description: TEXT.rowDescription4 },
        ]},
        { title: TEXT.title10, rows: [
          { id: `${p}antibot whitelist `, title: TEXT.title11, description: fill(TEXT.rowDescription5, { prefix: p }) },
          { id: `${p}antibot list`,        title: TEXT.title12,    description: TEXT.rowDescription6 },
        ]},
      ], [], { quoted: m });
    }

    if (sub === 'status') {
      const on = groupData.antibot?.on;
      const wl = getWhitelist(groupData);
      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text: fill(TEXT.text3, { value: on ? TEXT.onLabel : TEXT.offLabel, length: wl.length }),
        footer: on ? TEXT.footer7 : TEXT.footer8,
      }, [
        { label: on ? TEXT.label4 : TEXT.label5, cmd: `${p}antibot ${on ? 'off' : 'on'}` },
        { label: TEXT.label6,                     cmd: `${p}antibot scan` },
      ], { title: TEXT.title, body: on ? TEXT.body4 : TEXT.body5, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
    }

    const enable = sub === 'on';
    const wl     = getWhitelist(groupData);
    db.setGroup(m.from, { antibot: { on: enable, whitelist: wl } });

    const resultText = enable
      ? TEXT.result3
      : TEXT.result4;

    const thumbnailUrl = await getBrandThumbnail();
    return await actionCardWithAd(sock, m.from, {
      text:   resultText,
      footer: TEXT.footer9,
    }, [
      { label: enable ? TEXT.label7 : TEXT.label8, cmd: `${p}antibot ${enable ? 'off' : 'on'}` },
      { label: TEXT.label6,                            cmd: `${p}antibot scan` },
      { label: TEXT.label9,                            cmd: `${p}groupinfo` },
    ], { title: TEXT.title, body: TEXT.body6, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
  },
};
