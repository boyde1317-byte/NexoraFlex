import { randomBytes } from 'node:crypto';
import { getWhatsAppInventory, clearWhatsAppInventoryCache } from '../../lib/whatsappInventory.js';
import { findParticipant } from '../../core/serializer.js';

const pendingActions = new Map();
const PENDING_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_ACTIONS = 20;
const PAGE_SIZE = 35;

function parseTokens(input) {
  const source = String(input || '');
  const tokens = [];
  let token = '';
  let quote = null;
  let active = false;
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quote) {
      if (char === quote) quote = null;
      else if (char === '\\' && source[index + 1] === quote) token += source[++index];
      else token += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      active = true;
    } else if (/\s/.test(char)) {
      if (active) tokens.push(token);
      token = '';
      active = false;
    } else {
      token += char;
      active = true;
    }
  }
  if (quote) return null;
  if (active) tokens.push(token);
  return tokens;
}

function normalizedJid(value) {
  return String(value || '').split(':')[0].trim().toLowerCase();
}

function digits(value) {
  return String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
}

function sameAccount(left, right) {
  const a = normalizedJid(left);
  const b = normalizedJid(right);
  if (a && b && a === b) return true;
  const aDigits = digits(left);
  const bDigits = digits(right);
  return Boolean(aDigits && bDigits && aDigits === bDigits);
}

function unwrap(value) {
  return value?.result && typeof value.result === 'object' ? value.result : value;
}

function findExact(records, query, label) {
  const normalizedQuery = String(query || '').trim().toLowerCase();
  const matches = records.filter((record) =>
    record.jid.toLowerCase() === normalizedQuery || record.name.toLowerCase() === normalizedQuery
  );
  if (matches.length === 1) return { record: matches[0] };
  if (matches.length > 1) {
    return { error: `More than one ${label} has that name. Use an exact JID instead:\n${matches.map((item) => `${item.name} — ${item.jid}`).join('\n')}` };
  }
  return { error: `No ${label} matched exactly. Use ".aictl ${label === 'group' ? 'groups' : 'channels'}" to see available names and IDs.` };
}

function channelRecords(inventory) {
  return inventory.channels || [];
}

function participantByTarget(participants, target) {
  const query = String(target || '').trim();
  const queryDigits = digits(query);
  const matches = participants.filter((participant) => {
    const id = participant.id || participant.jid || '';
    return normalizedJid(id) === normalizedJid(query)
      || (queryDigits && (digits(id) === queryDigits || digits(participant.phoneNumber) === queryDigits));
  });
  return matches.length === 1 ? matches[0] : null;
}

async function requireGroupBotAdmin(sock, jid) {
  const metadata = await sock.groupMetadata(jid);
  const botParticipant = await findParticipant(metadata?.participants || [], sock.user?.id, sock);
  if (!botParticipant) throw new Error('Could not match the bot account to a participant in that group. No action was taken; check that the connected bot number is still in the group.');
  const role = botParticipant.admin;
  if (!(role === true || ['admin', 'superadmin'].includes(String(role || '').toLowerCase()))) {
    throw new Error('WhatsApp currently lists the connected bot account as a regular member, not a group admin. Your own admin role is separate; promote the bot account, then retry.');
  }
  return metadata;
}

function channelRole(metadata, sock) {
  const root = unwrap(metadata) || {};
  const thread = root.thread_metadata || root.threadMetadata || root;
  const viewer = root.viewer_metadata || root.viewerMetadata || {};
  const role = String(viewer.role || viewer.admin_role || viewer.adminRole || viewer.type || '').toLowerCase();
  const owner = thread.owner_jid || thread.ownerJid || thread.owner || root.owner;
  const verifiedByRole = ['owner', 'admin', 'moderator', 'superadmin'].includes(role)
    || viewer.is_admin === true
    || viewer.is_owner === true
    || viewer.isAdmin === true
    || viewer.isOwner === true;
  return verifiedByRole || (owner && sameAccount(typeof owner === 'object' ? owner.jid || owner.id : owner, sock.user?.id));
}

async function requireChannelAdmin(sock, jid) {
  if (typeof sock.newsletterMetadata !== 'function') {
    throw new Error('This connection does not expose channel metadata. No action was taken.');
  }
  const metadata = await sock.newsletterMetadata('jid', jid);
  if (!channelRole(metadata, sock)) {
    throw new Error('The channel API did not verify this account as an owner/admin. No action was taken.');
  }
  return metadata;
}

function pageReply(records, pageInput, label, errors, prefix) {
  const count = records.length;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const page = Math.max(1, Math.min(pages, Number.parseInt(pageInput, 10) || 1));
  const start = (page - 1) * PAGE_SIZE;
  const lines = records.slice(start, start + PAGE_SIZE).map((record, index) =>
    `${start + index + 1}. *${record.name}*\n   ${record.jid}${record.memberCount != null ? ` • ${record.memberCount} members` : ''}`
  );
  const status = errors ? Object.entries(errors).filter(([, error]) => error).map(([key]) => key).join(', ') : '';
  return `${label}: ${count} found${pages > 1 ? ` • page ${page}/${pages}` : ''}${status ? `\nUnavailable: ${status}` : ''}\n\n${lines.join('\n\n') || 'No entries found.'}${pages > 1 ? `\n\nNext page: ${prefix}aictl ${label === 'Participating groups' ? 'groups' : 'channels'} ${Math.min(page + 1, pages)}` : ''}`;
}

function cleanValue(value, label, maxLength) {
  const result = String(value || '').trim();
  if (!result) throw new Error(`Provide a ${label}.`);
  if (result.length > maxLength) throw new Error(`${label} must be ${maxLength} characters or fewer.`);
  return result;
}

function groupMutation(action, value) {
  const verb = String(action || '').toLowerCase();
  if (['rename', 'name', 'set-name'].includes(verb)) {
    const next = cleanValue(value, 'new group name', 100);
    return { kind: 'group-name', value: next, summary: `rename group to "${next}"` };
  }
  if (['description', 'desc', 'set-description'].includes(verb)) {
    return { kind: 'group-description', value: cleanValue(value, 'new group description', 500), summary: 'change the group description' };
  }
  if (['announce', 'mute', 'unmute'].includes(verb)) {
    const mode = verb === 'mute' ? 'on' : verb === 'unmute' ? 'off' : String(value || '').toLowerCase();
    if (!['on', 'off'].includes(mode)) throw new Error('Use announce on or announce off.');
    return { kind: 'group-announcement', value: mode === 'on', summary: `${mode === 'on' ? 'restrict messages to admins in' : 'allow all members to message in'} the group` };
  }
  if (['edit', 'lock-info'].includes(verb)) {
    const mode = String(value || '').toLowerCase();
    if (!['on', 'off'].includes(mode)) throw new Error('Use edit on or edit off.');
    return { kind: 'group-edit', value: mode === 'on', summary: `${mode === 'on' ? 'restrict group-info edits to admins in' : 'allow members to edit info in'} the group` };
  }
  if (['remove', 'promote', 'demote'].includes(verb)) {
    const target = cleanValue(value, 'exact participant JID or phone number', 100);
    return { kind: `group-${verb}`, target, summary: `${verb} participant ${target}` };
  }
  throw new Error('Allowed group actions: info, rename, description, announce, edit, remove, promote, demote.');
}

function channelMutation(action, value) {
  const verb = String(action || '').toLowerCase();
  if (['rename', 'name', 'set-name'].includes(verb)) {
    const next = cleanValue(value, 'new channel name', 100);
    return { kind: 'channel-name', value: next, summary: `rename channel to "${next}"` };
  }
  if (['description', 'desc', 'set-description'].includes(verb)) {
    const next = cleanValue(value, 'new channel description', 500);
    return { kind: 'channel-description', value: next, summary: 'change the channel description' };
  }
  if (['reactions', 'reaction-mode'].includes(verb)) {
    const mode = String(value || '').toLowerCase();
    if (!['all', 'followers', 'none'].includes(mode)) throw new Error('Reaction mode must be all, followers, or none.');
    return { kind: 'channel-reactions', value: mode, summary: `set channel reactions to ${mode}` };
  }
  throw new Error('Allowed channel actions: info, rename, description, reactions. Delete and ownership-transfer actions are intentionally unavailable.');
}

function prunePending() {
  const now = Date.now();
  for (const [token, pending] of pendingActions) {
    if (pending.expiresAt <= now) pendingActions.delete(token);
  }
  while (pendingActions.size >= MAX_PENDING_ACTIONS) {
    pendingActions.delete(pendingActions.keys().next().value);
  }
}

function stageAction({ sock, m, surface, record, mutation, prefix }) {
  prunePending();
  const token = randomBytes(4).toString('hex');
  pendingActions.set(token, {
    sock,
    accountJid: normalizedJid(sock.user?.id),
    sender: m.sender,
    requestChat: m.from,
    surface,
    jid: record.jid,
    name: record.name,
    mutation,
    expiresAt: Date.now() + PENDING_TTL_MS,
  });
  const location = m.isGroup ? 'this group' : 'this DM';
  return `Action prepared: *${mutation.summary}*\nTarget: *${record.name}* (${record.jid})\n\nNothing has changed yet. To execute this exact action, send:\n`.concat(`${prefix}aictl confirm ${token}\n\nToken expires in 2 minutes and works only in ${location}.`);
}

async function inspectGroup(sock, group) {
  const metadata = await sock.groupMetadata(group.jid);
  return `*${metadata.subject || group.name}*\nID: ${group.jid}\nMembers: ${metadata.participants?.length ?? 'unknown'}\nDescription: ${(metadata.desc || 'None').slice(0, 300)}\nMessages admin-only: ${metadata.announce ? 'yes' : 'no'}\nInfo edits admin-only: ${metadata.restrict ? 'yes' : 'no'}`;
}

async function inspectChannel(sock, channel) {
  const raw = typeof sock.newsletterMetadata === 'function'
    ? await sock.newsletterMetadata('jid', channel.jid)
    : null;
  const metadata = unwrap(raw) || {};
  const viewer = metadata.viewer_metadata || metadata.viewerMetadata || {};
  return `*${channel.name}*\nID: ${channel.jid}\nDescription: ${(channel.description || '').slice(0, 300) || 'None'}\nYour role: ${String(viewer.role || viewer.admin_role || 'not reported')}`;
}

async function executePending(sock, m, token) {
  const pending = pendingActions.get(String(token || '').toLowerCase());
  if (!pending) throw new Error('No pending action matches that token. It may have expired or already been used.');
  if (pending.sender !== m.sender || pending.requestChat !== m.from) throw new Error('This confirmation belongs to a different owner chat.');
  if (pending.expiresAt <= Date.now()) {
    pendingActions.delete(String(token).toLowerCase());
    throw new Error('Confirmation expired. Prepare the action again.');
  }
  if (pending.accountJid !== normalizedJid(sock.user?.id)) throw new Error('The active WhatsApp account changed. Prepare the action again from the correct session.');
  pendingActions.delete(String(token).toLowerCase());

  const { surface, jid, mutation } = pending;
  if (surface === 'group') {
    const metadata = await requireGroupBotAdmin(sock, jid);
    if (mutation.kind.startsWith('group-') && ['group-remove', 'group-promote', 'group-demote'].includes(mutation.kind)) {
      const target = participantByTarget(metadata.participants || [], mutation.target);
      if (!target) throw new Error('That exact participant is no longer in the group. No action was taken.');
      if (sameAccount(target.id || target.jid, sock.user?.id)) throw new Error('The connected bot account cannot change its own group role.');
      if (target.admin === 'superadmin') throw new Error('The group owner/superadmin is protected from this action.');
      if (mutation.kind === 'group-remove') await sock.groupParticipantsUpdate(jid, [target.id || target.jid], 'remove');
      if (mutation.kind === 'group-promote') {
        if (target.admin) throw new Error('That participant is already an admin.');
        await sock.groupParticipantsUpdate(jid, [target.id || target.jid], 'promote');
      }
      if (mutation.kind === 'group-demote') {
        if (!target.admin) throw new Error('That participant is not an admin.');
        await sock.groupParticipantsUpdate(jid, [target.id || target.jid], 'demote');
      }
    } else if (mutation.kind === 'group-name') {
      await sock.groupUpdateSubject(jid, mutation.value);
    } else if (mutation.kind === 'group-description') {
      await sock.groupUpdateDescription(jid, mutation.value);
    } else if (mutation.kind === 'group-announcement') {
      await sock.groupSettingUpdate(jid, mutation.value ? 'announcement' : 'not_announcement');
    } else if (mutation.kind === 'group-edit') {
      await sock.groupSettingUpdate(jid, mutation.value ? 'locked' : 'unlocked');
    }
  } else {
    await requireChannelAdmin(sock, jid);
    if (mutation.kind === 'channel-name') await sock.newsletterUpdateName(jid, mutation.value);
    else if (mutation.kind === 'channel-description') await sock.newsletterUpdateDescription(jid, mutation.value);
    else if (mutation.kind === 'channel-reactions') await sock.newsletterReactionMode(jid, mutation.value);
  }
  clearWhatsAppInventoryCache(sock);
  return `Confirmed. *${mutation.summary}* completed for *${pending.name}*. If WhatsApp rejected it, no change was made.`;
}

export default {
  name: 'aictl',
  aliases: ['aiadmin', 'chatadmin'],
  category: 'owner',
  description: 'Privately inspect groups/channels and prepare confirmed remote actions; use `.aictl here` for the current group.',
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    if (!(await m.isOwner)) return m.reply('Control actions are restricted to the configured WhatsApp owner.');
    const tokens = parseTokens(args.join(' '));
    if (!tokens) return m.reply('Unclosed quote. Put group or channel names with spaces in quotes.');
    const [surface, target, action, ...rest] = tokens;
    const command = String(surface || 'help').toLowerCase();
    if (m.isGroup && !['here', 'confirm', 'cancel', 'help', '?'].includes(command)) {
      return m.reply('In groups, use `.aictl here …` to inspect or manage only this group. Group/channel inventory and remote controls remain DM-only.');
    }

    try {
      if (command === 'confirm') return m.reply(await executePending(sock, m, target));
      if (command === 'cancel') {
        const pending = pendingActions.get(String(target || '').toLowerCase());
        if (!pending || pending.sender !== m.sender || pending.requestChat !== m.from) throw new Error('No matching pending action to cancel.');
        pendingActions.delete(String(target).toLowerCase());
        return m.reply('Pending action cancelled.');
      }
      if (command === 'help' || command === '?') {
        if (m.isGroup) {
          return m.reply([
            '*Current-group control*',
            `${p}aictl here info`,
            `${p}aictl here rename "new name"`,
            `${p}aictl here description "text"`,
            `${p}aictl here announce on|off`,
            `${p}aictl here edit on|off`,
            `${p}aictl here promote|demote|remove <exact phone/JID>`,
            `${p}aictl confirm <one-time token>`,
            `${p}aictl cancel <one-time token>`,
            '',
            'Only the configured owner can use these commands. Changes require bot-admin verification and a one-time confirmation in this group; group members can see the request and confirmation prompt.',
          ].join('\n'));
        }
        return m.reply([
          '*Private WhatsApp control*',
          `${p}aictl groups [page]`,
          `${p}aictl channels [page]`,
          `${p}aictl group "exact group name" info`,
          `${p}aictl group "exact group name" rename "new name"`,
          `${p}aictl group "exact group name" description "text"`,
          `${p}aictl group "exact group name" announce on|off`,
          `${p}aictl group "exact group name" edit on|off`,
          `${p}aictl group "exact group name" promote|demote|remove <exact phone/JID>`,
          `${p}aictl channel "exact followed channel name" info`,
          `${p}aictl channel "exact followed channel name" rename|description|reactions <value>`,
          `${p}aictl confirm <one-time token>`,
          `${p}aictl cancel <one-time token>`,
          '',
          'Every change requires an exact, one-time confirmation in this same DM. The connected WhatsApp account must have the required admin role. Channel inventory means channels this account follows; it is not a directory of every public channel.',
        ].join('\n'));
      }

      if (command === 'here') {
        if (!m.isGroup) throw new Error('`.aictl here …` works only inside the group you want to inspect or manage.');
        const verb = String(target || '').toLowerCase();
        if (!verb) throw new Error(`Use ${p}aictl here info or ${p}aictl here <action> <value>.`);
        const metadata = await sock.groupMetadata(m.from);
        const group = { jid: m.from, name: metadata.subject || m.from };
        if (verb === 'info') return m.reply(await inspectGroup(sock, group));
        const mutation = groupMutation(verb, [action, ...rest].filter(Boolean).join(' '));
        const verified = await requireGroupBotAdmin(sock, group.jid);
        if (['group-remove', 'group-promote', 'group-demote'].includes(mutation.kind)) {
          const participant = participantByTarget(verified.participants || [], mutation.target);
          if (!participant) throw new Error('Use an exact participant phone number or JID that is currently in this group.');
          mutation.target = participant.id || participant.jid;
        }
        return m.reply(stageAction({ sock, m, surface: 'group', record: group, mutation, prefix: p }));
      }

      const inventory = await getWhatsAppInventory(sock);
      if (command === 'groups') return m.reply(pageReply(inventory.groups, target, 'Participating groups', { groups: inventory.errors.groups }, p));
      if (command === 'channels') return m.reply(pageReply(channelRecords(inventory), target, 'Followed channels', { channels: inventory.errors.channels }, p));

      if (command === 'group') {
        if (inventory.errors.groups) throw new Error(`Could not read participating groups: ${inventory.errors.groups}`);
        const resolved = findExact(inventory.groups, target, 'group');
        if (resolved.error) throw new Error(resolved.error);
        const group = resolved.record;
        if (String(action || '').toLowerCase() === 'info') return m.reply(await inspectGroup(sock, group));
        const mutation = groupMutation(action, rest.join(' '));
        await requireGroupBotAdmin(sock, group.jid);
        if (['group-remove', 'group-promote', 'group-demote'].includes(mutation.kind)) {
          const metadata = await sock.groupMetadata(group.jid);
          const participant = participantByTarget(metadata.participants || [], mutation.target);
          if (!participant) throw new Error('Use an exact participant phone number or JID that is currently in the group.');
          mutation.target = participant.id || participant.jid;
        }
        return m.reply(stageAction({ sock, m, surface: 'group', record: group, mutation, prefix: p }));
      }

      if (command === 'channel') {
        if (inventory.errors.channels) throw new Error(`Could not read followed channels: ${inventory.errors.channels}`);
        const resolved = findExact(channelRecords(inventory), target, 'channel');
        if (resolved.error) throw new Error(resolved.error);
        const channel = resolved.record;
        if (String(action || '').toLowerCase() === 'info') return m.reply(await inspectChannel(sock, channel));
        const mutation = channelMutation(action, rest.join(' '));
        await requireChannelAdmin(sock, channel.jid);
        return m.reply(stageAction({ sock, m, surface: 'channel', record: channel, mutation, prefix: p }));
      }

      return m.reply(`Unknown control command. Use ${p}aictl help.`);
    } catch (error) {
      return m.reply(`Control request blocked: ${error.message || error}`);
    }
  },
};
