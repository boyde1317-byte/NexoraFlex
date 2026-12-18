// Stored per-group; execution is open to everyone and never shadows a
// built-in (registry lookup first). {sender}/{chat} fill at run time.
import { db } from '../../database/db.js';
import { client } from '../../core/client.js';
import { richTableCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Define group text commands. Usage: .setcmd .name <text> | .setcmd del .name | .setcmd list',
  empty: 'No custom commands set yet.\nCreate one: *{prefix}setcmd .hug some text*',
  title: '✦ Custom Commands ✦',
  message: 'Command',
  message2: 'Text',
  message3: 'By',
  footer: '{length}/{MAX_CMDS} used · {prefix}setcmd del {prefix}<name> to remove',
  usage: 'Usage: *{prefix}setcmd del {prefix}<name>*',
  empty2: 'No custom command *{prefix}{name}* in this group.',
  message4: 'Custom command *{prefix}{name}* removed.',
  usage2: 'Usage:\n*{prefix}setcmd .name <reply text>* — create\n*{prefix}setcmd del .name* — remove\n*{prefix}setcmd list* — show all\n\nPlaceholders: *{sender}* (name), *{chat}* (group name)',
  error: 'Give me some text: *{prefix}setcmd .{name} <text>*',
  error2: '*{prefix}{name}* is a built-in command — pick a different name.',
  tooBig: 'Text too long — max {MAX_CHARS} chars.',
  error3: 'Command limit reached ({MAX_CMDS}). Remove one with *{prefix}setcmd del* first.',
  message5: 'Custom command *{prefix}{name}* {value}.\nTry it: *{prefix}{name}*',
};

const MAX_CMDS  = 20;
const MAX_CHARS = 300;

const normCmd = (raw) => raw.toLowerCase().replace(/^[.!$#%^&*]+/, '');

export function getCustomCommands(jid) {
  return db.getGroup(jid)?.customCommands || {};
}

export function findCustomCommand(jid, name) {
  const cmds = getCustomCommands(jid);
  return cmds[normCmd(name)] || null;
}

export default {
  name: 'setcmd',
  aliases: ['customcmd'],
  category: 'group',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { groupOnly: true, admin: true, owner: true },
  execute: async ({ sock, m, args, prefix }) => {
    const sub = (args[0] || '').toLowerCase();
    const rest = args.slice(1);

    if (sub === 'list' || sub === 'ls') {
      const cmds = getCustomCommands(m.from);
      const names = Object.keys(cmds);
      if (!names.length) {
        return await m.reply.info(
          fill(TEXT.empty, { prefix })
        );
      }
      return await richTableCard(sock, m.from, {
        title: TEXT.title,
        headers: [TEXT.message, TEXT.message2, TEXT.message3],
        rows: names.map(n => [
          `${prefix}${n}`,
          (cmds[n].text.length > 60 ? cmds[n].text.slice(0, 57) + '…' : cmds[n].text),
          cmds[n].createdBy || '—',
        ]),
        footer: fill(TEXT.footer, { length: names.length, MAX_CMDS, prefix }),
      }, { quoted: m });
    }

    if (sub === 'del' || sub === 'remove' || sub === 'rm') {
      const name = normCmd(rest[0] || '');
      if (!name) return await m.reply.error(fill(TEXT.usage, { prefix }));
      const cmds = getCustomCommands(m.from);
      if (!cmds[name]) return await m.reply.error(fill(TEXT.empty2, { prefix, name }));
      delete cmds[name];
      db.setGroup(m.from, { customCommands: cmds });
      return await m.reply.success(fill(TEXT.message4, { prefix, name }));
    }

    const name = normCmd(sub);
    if (!name) {
      return await m.reply.error(
        fill(TEXT.usage2, { prefix })
      );
    }
    const text = rest.join(' ').trim();
    if (!text) return await m.reply.error(fill(TEXT.error, { prefix, name }));
    if (client.commands.has(name) || client.aliases.has(name)) {
      return await m.reply.error(fill(TEXT.error2, { prefix, name }));
    }
    if (text.length > MAX_CHARS) return await m.reply.error(fill(TEXT.tooBig, { MAX_CHARS }));

    const cmds = { ...getCustomCommands(m.from) };
    if (!cmds[name] && Object.keys(cmds).length >= MAX_CMDS) {
      return await m.reply.error(fill(TEXT.error3, { MAX_CMDS, prefix }));
    }

    cmds[name] = {
      text,
      createdBy: (m.pushName || 'admin'),
      createdAt: Date.now(),
    };
    db.setGroup(m.from, { customCommands: cmds });
    return await m.reply.success(
      fill(TEXT.message5, { prefix, name, value: 'set' })
    );
  },
};
