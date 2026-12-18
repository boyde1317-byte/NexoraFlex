import { selectMenu, actionCardWithAd, richTableCard } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Banned-words protection. Usage: .antiword add <word> | remove <word> | list | on | off',
  usage: 'Usage: `{prefix}antiword {sub} <word>`',
  already: '"{word}" is already banned in this group.',
  message: '"{word}" is not on the banned list.',
  result: '🔒 *"{word}" is now BANNED*\n\nNon-admins sending it will be deleted and warned. 3 warnings = removal.',
  result2: '🔓 *"{word}" is now ALLOWED*\n\nIt has been removed from the banned list.',
  text: '{resultText}\n\n_Banned words: {length}_',
  label: 'Disable Protection',
  label2: 'Enable Protection',
  label3: 'View Banned Words',
  title: 'ANTI-WORD',
  body: 'Word banned',
  body2: 'Word allowed',
  empty: 'No banned words yet. Add one with `{prefix}antiword add <word>`.',
  title2: '🚫 BANNED WORDS',
  message2: 'Word',
  footer: 'Protection is ON',
  footer2: 'Protection is OFF',
  onLabel2: '✅ ON',
  offLabel2: '❌ OFF',
  text2: '🛡️ *ANTI-WORD PROTECTION*\n\nStatus: *{on}*\nBanned words: *{length}*\n\nSelect an action from the list below:',
  footer3: 'Deletes banned words from non-admins',
  title3: '⚙️ Anti-Word Settings ({on})',
  title4: 'Protection Control',
  title5: '✅ Enable Protection',
  rowDescription: 'Delete messages containing banned words',
  title6: '❌ Disable Protection',
  rowDescription2: 'Banned words will be allowed through',
  title7: '📊 Check Status',
  rowDescription3: 'Show current protection state',
  title8: '📜 Banned Words',
  rowDescription4: 'View the banned word list',
  title9: 'Manage Words',
  title10: '➕ Add a Word',
  rowDescription5: 'Use: {prefix}antiword add <word>',
  title11: '➖ Remove a Word',
  rowDescription6: 'Use: {prefix}antiword remove <word>',
  text3: '🛡️ *ANTI-WORD STATUS*\n\nProtection: *{value}*\nBanned words: *{length}*',
  footer4: 'Banned words are being deleted.',
  footer5: 'No enforcement in place.',
  label4: 'Disable Now',
  label5: 'Enable Now',
  label6: 'Banned Words',
  body3: 'Enabled',
  body4: 'Disabled',
  result3: '🔒 *Anti-word protection ENABLED*\n\nMessages from non-admins containing any of the {length} banned words will be deleted. 3 warnings = removal.{note}',
  result4: '🔓 *Anti-word protection DISABLED*\n\nBanned words are stored but no longer enforced.',
  footer6: 'Setting saved for this group',
  label7: 'Disable Again',
  label8: 'Re-enable',
  body5: 'Setting saved',
  protectionIsOn: 'Protection is ON',
  protectionIsOff: '⚠️ Protection is OFF — turn it on with {prefix}antiword on',
  onLabel: '✅ Enabled',
  offLabel: '❌ Disabled',
  note: '\n\n⚠️ _No words banned yet — add some with `{prefix}antiword add <word>`._',
};

const getWords = (groupData) =>
  (Array.isArray(groupData.antiword?.words) ? groupData.antiword.words : []);

export default {
  name: 'antiword',
  aliases: ['badword', 'banword'],
  category: 'group',
  description: TEXT.description,
  permissions: { groupOnly: true, admin: true },
  cooldown: 3000,
  execute: async ({ m, sock, args, db, prefix }) => {
    const p         = prefix || '.';
    const groupData  = db.getGroup(m.from);
    const sub        = args[0]?.toLowerCase();

    if (sub === 'add' || sub === 'remove') {
      const word = args.slice(1).join(' ').trim().toLowerCase().replace(/\s+/g, ' ');
      if (!word) {
        return await m.reply.warn(fill(TEXT.usage, { prefix: p, sub }));
      }
      const words    = getWords(groupData);
      const exists    = words.includes(word);
      const nextWords = sub === 'add'
        ? (exists ? words : [...words, word])
        : words.filter((w) => w !== word);

      if (sub === 'add' && exists) {
        return await m.reply.warn(fill(TEXT.already, { word }));
      }
      if (sub === 'remove' && !exists) {
        return await m.reply.warn(fill(TEXT.message, { word }));
      }

      const on = groupData.antiword?.on ?? false;
      db.setGroup(m.from, { antiword: { on, words: nextWords } });

      const resultText = sub === 'add'
        ? fill(TEXT.result, { word })
        : fill(TEXT.result2, { word });

      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text:   fill(TEXT.text, { resultText, length: nextWords.length }),
        footer: on ? TEXT.protectionIsOn : fill(TEXT.protectionIsOff, { prefix: p }),
      }, [
        { label: on ? TEXT.label : TEXT.label2, cmd: `${p}antiword ${on ? 'off' : 'on'}` },
        { label: TEXT.label3,                                cmd: `${p}antiword list` },
      ], { title: TEXT.title, body: sub === 'add' ? TEXT.body : TEXT.body2, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
    }

    if (sub === 'list') {
      const words = getWords(groupData);
      if (!words.length) {
        return await m.reply.info(fill(TEXT.empty, { prefix: p }));
      }
      return await richTableCard(sock, m.from, {
        title: TEXT.title2,
        headers: ['#', TEXT.message2],
        rows: words.map((w, i) => [String(i + 1), w]),
        footer: groupData.antiword?.on ? TEXT.footer : TEXT.footer2,
      }, { quoted: m });
    }

    if (!sub || !['on', 'off', 'status'].includes(sub)) {
      const on    = groupData.antiword?.on ? TEXT.onLabel2 : TEXT.offLabel2;
      const words = getWords(groupData);
      return await selectMenu(sock, m.from, {
        text: fill(TEXT.text2, { on, length: words.length }),
        footer: TEXT.footer3,
      }, fill(TEXT.title3, { on }), [
        { title: TEXT.title4, rows: [
          { id: `${p}antiword on`,     title: TEXT.title5,  description: TEXT.rowDescription },
          { id: `${p}antiword off`,    title: TEXT.title6, description: TEXT.rowDescription2 },
          { id: `${p}antiword status`, title: TEXT.title7,       description: TEXT.rowDescription3 },
          { id: `${p}antiword list`,   title: TEXT.title8,      description: TEXT.rowDescription4 },
        ]},
        { title: TEXT.title9, rows: [
          { id: `${p}antiword add `,   title: TEXT.title10,        description: fill(TEXT.rowDescription5, { prefix: p }) },
          { id: `${p}antiword remove `, title: TEXT.title11,     description: fill(TEXT.rowDescription6, { prefix: p }) },
        ]},
      ], [], { quoted: m });
    }

    if (sub === 'status') {
      const on    = groupData.antiword?.on;
      const words = getWords(groupData);
      const thumbnailUrl = await getBrandThumbnail();
      return await actionCardWithAd(sock, m.from, {
        text:   fill(TEXT.text3, { value: on ? TEXT.onLabel : TEXT.offLabel, length: words.length }),
        footer: on ? TEXT.footer4 : TEXT.footer5,
      }, [
        { label: on ? TEXT.label4 : TEXT.label5, cmd: `${p}antiword ${on ? 'off' : 'on'}` },
        { label: TEXT.label6,                          cmd: `${p}antiword list` },
      ], { title: TEXT.title, body: on ? TEXT.body3 : TEXT.body4, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
    }

    const enable  = sub === 'on';
    const words   = getWords(groupData);
    db.setGroup(m.from, { antiword: { on: enable, words } });

    const resultText = enable
      ? fill(TEXT.result3, { length: words.length, note: !words.length ? fill(TEXT.note, { prefix: p }) : '' })
      : TEXT.result4;

    const thumbnailUrl = await getBrandThumbnail();
    return await actionCardWithAd(sock, m.from, {
      text:   resultText,
      footer: TEXT.footer6,
    }, [
      { label: enable ? TEXT.label7 : TEXT.label8, cmd: `${p}antiword ${enable ? 'off' : 'on'}` },
      { label: TEXT.label6,                          cmd: `${p}antiword list` },
    ], { title: TEXT.title, body: TEXT.body5, thumbnailUrl, originalImageUrl: thumbnailUrl }, { quoted: m });
  },
};
