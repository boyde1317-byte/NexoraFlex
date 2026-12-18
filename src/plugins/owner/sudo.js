import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { config } from '../../../config/index.js';
import { db } from '../../database/db.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  usageAddownerNumberAddowner: "Usage: `.addowner <number>` or `.addowner @user`\nExample: `.addowner 2335XXXXXXXXX`",
  reAlreadyOwner: "You're already an owner.",
  numberAlreadyRootOwner: "{number} is already a root owner (configured in .env).",
  numberAlreadySudoOwner: "{number} is already a sudo owner.",
  newSudoOwnerAdded: "✅ New sudo owner added",
  number: "👤 Number  : {number}",
  addedByAddedBy: "🎟️ Added by : {addedBy}",
  dateLocaleString: "📅 Date    : {localeString}",
  ownerNowHasFull: "_This owner now has full access to all owner commands._",
  sudoOwnerAdded: "Sudo Owner Added",
  usageDelownerNumberDelowner: "Usage: `.delowner <number>` or `.delowner @user`\nExample: `.delowner 2335XXXXXXXXX`",
  numberRootOwnerConfigured: `{number} is a root owner (configured in .env) and cannot be removed.
Remove them from OWNER_NUMBERS in your .env file instead.`,
  numberNotSudoOwner: "{number} is not a sudo owner.",
  sudoOwnerRemoved2: "🗑️ Sudo owner removed",
  number2: "👤 Number   : {number}",
  removedByRemovedBy: "🎟️ Removed by : {removedBy}",
  dateLocaleString2: "📅 Date     : {localeString}",
  sudoOwnerRemoved: "Sudo Owner Removed",
  rootOwnersEnv: "═══ Root Owners (.env) ═══",
  noneConfigured: "  (none configured)",
  numRoot: "  {i}. {num} ← root",
  sudoOwnersRuntime: "═══ Sudo Owners (runtime) ═══",
  noneAdded: "  (none added)",
  number3: "  {i}. {number}",
  addedByDate: "     added by {by} on {date}",
  totalCountRootCount: "Total: {count} root + {count2} sudo = {count3} owners",
  ownerList: "Owner List",
  description: "Manage sudo owners. Sub-commands: .addowner <number|@user>, .delowner <number|@user>, .owners",
};

/** Sanitize a phone number: digits only, no + or @s.whatsapp.net */
function sanitizeNumber(input) {
  if (!input) return '';
  return String(input).replace(/[^0-9]/g, '');
}

/** Convert a raw number to a JID */
function numberToJid(num) {
  return `${num}@s.whatsapp.net`;
}

/** Get the current sudo owners list from the database */
function getSudoOwners() {
  const settings = db.getSettings();
  if (!Array.isArray(settings.sudoOwners)) {
    db.setSettings({ sudoOwners: [] });
    return [];
  }
  return settings.sudoOwners;
}

/** Save the sudo owners list to the database */
function setSudoOwners(list) {
  db.setSettings({ sudoOwners: list });
}

/** Check if a number is a root owner (from env) */
function isRootOwner(num) {
  return config.owner.includes(num);
}

/** Check if a number is already a sudo owner */
function isSudoOwner(num) {
  return getSudoOwners().some(o => o.number === num);
}

/** Resolve the target JID from args or mention or quoted message */
async function resolveTarget(sock, args, m) {
  // Priority: mentioned JID > quoted sender > raw number from args
  const resolveJid = async (jid) => {
    if (String(jid).endsWith('@lid')) {
      const id = await resolveDisplayIdentity(sock, jid, m.isGroup ? m.from : null);
      return { jid, number: id.number || null };
    }
    return { jid, number: sanitizeNumber(jid.split('@')[0]) };
  };
  if (m.mentioned?.length > 0) return await resolveJid(m.mentioned[0]);

  if (m.quoted?.sender) return await resolveJid(m.quoted.sender);

  // Try to parse a raw number from args
  const rawArg = args[0] || '';
  const num = sanitizeNumber(rawArg);
  if (num.length < 7 || num.length > 15) return null;
  return { jid: numberToJid(num), number: num };
}

async function handleAddOwner({ m, sock, args }) {
  const target = await resolveTarget(sock, args, m);
  if (!target) {
    return await m.reply.error(
      TEXT.usageAddownerNumberAddowner
    );
  }

  const { number, jid } = target;

  // Can't add yourself (you're already an owner if you can run this)
  if (number === sanitizeNumber(m.sender.split('@')[0])) {
    return await m.reply.error(TEXT.reAlreadyOwner);
  }

  // Already a root owner
  if (isRootOwner(number)) {
    return await m.reply.warn(fill(TEXT.numberAlreadyRootOwner, { number: number }));
  }

  // Already a sudo owner
  if (isSudoOwner(number)) {
    return await m.reply.warn(fill(TEXT.numberAlreadySudoOwner, { number: number }));
  }

  // Add to database
  const owners = getSudoOwners();
  const addedBy = ((await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null)).number || sanitizeNumber(m.sender.split('@')[0]));
  owners.push({
    number,
    name: '',
    addedBy,
    addedDate: Date.now(),
  });
  setSudoOwners(owners);

  const lines = [
    TEXT.newSudoOwnerAdded,
    ``,
    fill(TEXT.number, { number: number }),
    fill(TEXT.addedByAddedBy, { addedBy: addedBy }),
    fill(TEXT.dateLocaleString, { localeString: new Date().toLocaleString() }),
    ``,
    TEXT.ownerNowHasFull,
  ];

  return await m.reply(asciiBuilder.box(TEXT.sudoOwnerAdded, lines), {
    mentions: jid ? [jid] : [],
    contextInfo: buildEnrichedContextInfo(),
  });
}

async function handleDelOwner({ m, sock, args }) {
  const target = await resolveTarget(sock, args, m);
  if (!target) {
    return await m.reply.error(
      TEXT.usageDelownerNumberDelowner
    );
  }

  const { number, jid } = target;

  // Can't remove root owners
  if (isRootOwner(number)) {
    return await m.reply.error(
      fill(TEXT.numberRootOwnerConfigured, { number: number })
    );
  }

  // Not a sudo owner
  if (!isSudoOwner(number)) {
    return await m.reply.warn(fill(TEXT.numberNotSudoOwner, { number: number }));
  }

  // Remove from database
  const owners = getSudoOwners().filter(o => o.number !== number);
  setSudoOwners(owners);

  const removedBy = ((await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null)).number || sanitizeNumber(m.sender.split('@')[0]));
  const lines = [
    TEXT.sudoOwnerRemoved2,
    ``,
    fill(TEXT.number2, { number: number }),
    fill(TEXT.removedByRemovedBy, { removedBy: removedBy }),
    fill(TEXT.dateLocaleString2, { localeString: new Date().toLocaleString() }),
  ];

  return await m.reply(asciiBuilder.box(TEXT.sudoOwnerRemoved, lines), {
    mentions: jid ? [jid] : [],
    contextInfo: buildEnrichedContextInfo(),
  });
}

async function handleListOwners({ m }) {
  const rootOwners = config.owner;
  const sudoOwners = getSudoOwners();

  const lines = [];

  // Root owners
  lines.push(TEXT.rootOwnersEnv);
  if (rootOwners.length === 0) {
    lines.push(TEXT.noneConfigured);
  } else {
    rootOwners.forEach((num, i) => {
      lines.push(fill(TEXT.numRoot, { i: i + 1, num: num }));
    });
  }

  // Sudo owners
  lines.push('');
  lines.push(TEXT.sudoOwnersRuntime);
  if (sudoOwners.length === 0) {
    lines.push(TEXT.noneAdded);
  } else {
    sudoOwners.forEach((o, i) => {
      const date = o.addedDate ? new Date(o.addedDate).toLocaleDateString() : 'unknown';
      const by = o.addedBy || 'unknown';
      lines.push(fill(TEXT.number3, { i: i + 1, number: o.number }));
      lines.push(fill(TEXT.addedByDate, { by: by, date: date }));
    });
  }

  lines.push('');
  lines.push(fill(TEXT.totalCountRootCount, { count: rootOwners.length, count2: sudoOwners.length, count3: rootOwners.length + sudoOwners.length }));

  return await m.reply(asciiBuilder.box(TEXT.ownerList, lines), {
    contextInfo: buildEnrichedContextInfo(),
  });
}

export default {
  name: 'sudo',
  aliases: ['addowner', 'delowner', 'rmowner', 'owners', 'sudolist'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 2000,
  permissions: { owner: true },

  execute: async (ctx) => {
    const { m, args } = ctx;

    // Determine which sub-command was used based on the alias/first arg
    const cmdText = m.body?.trim().split(/\s+/)[0]?.toLowerCase() || '';
    // Strip prefix from cmdText
    const prefixMatch = config.prefix.find(p => cmdText.startsWith(p));
    const subCmd = prefixMatch ? cmdText.slice(prefixMatch.length) : cmdText;

    // If the command itself is an alias like .addowner or .delowner, use that
    if (subCmd === 'addowner' || subCmd === 'add') {
      return await handleAddOwner(ctx);
    }

    if (subCmd === 'delowner' || subCmd === 'rmowner' || subCmd === 'del' || subCmd === 'remove') {
      return await handleDelOwner(ctx);
    }

    // Default: if first arg looks like a number or @mention, treat as addowner
    if (args.length > 0 || m.mentioned?.length > 0 || m.quoted) {
      const firstArg = args[0] || '';
      const subAction = firstArg.toLowerCase();

      if (subAction === 'add' || subAction === 'a') {
        return await handleAddOwner({ ...ctx, args: args.slice(1) });
      }

      if (subAction === 'del' || subAction === 'remove' || subAction === 'rm' || subAction === 'd') {
        return await handleDelOwner({ ...ctx, args: args.slice(1) });
      }

      if (subAction === 'list' || subAction === 'ls' || subAction === 'all') {
        return await handleListOwners(ctx);
      }

      // No sub-action keyword — default to addowner
      return await handleAddOwner(ctx);
    }

    // No args — show the list
    return await handleListOwners(ctx);
  },
};
