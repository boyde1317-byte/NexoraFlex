import { getWhatsAppInventory, clearWhatsAppInventoryCache } from '../../lib/whatsappInventory.js';
import { findParticipant } from '../../core/serializer.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  moreThanOneLabel: `More than one {label} has that name. Use an exact JID instead:
{list}`,
  noLabelMatchedExactly: "No {label} matched exactly. Use \".aictl {channels}\" to see available names and IDs.",
  couldNotMatchBot: "Could not match the bot account to a participant in that group. No action was taken; check that the connected bot number is still in the group.",
  whatsappCurrentlyListsConnected: "WhatsApp currently lists the connected bot account as a regular member, not a group admin. Your own admin role is separate; promote the bot account, then retry.",
  connectionDoesNotExpose: "This connection does not expose channel metadata. No action was taken.",
  channelApiDidNot: "The channel API did not verify this account as an owner/admin. No action was taken.",
  indexNameJidValue: `{index}. *{name}*
   {jid}{value}`,
  labelCountFoundValue: `{label}: {count} found{pageNote}{unavailableNote}

{list}{nextPageNote}`,
  provideLabel: "Provide a {label}.",
  labelMustBeMax: "{label} must be {maxLength} characters or fewer.",
  renameGroupNext: "rename group to \"{next}\"",
  changeGroupDescription: "change the group description",
  useAnnounceOff: "Use announce on or announce off.",
  actionTheGroup: "{action} the group",
  showGroupInviteLink: "show the group invite link",
  revokeResetGroupInvite: "revoke and reset the group invite link",
  provideParticipantPhoneNumber: "Provide a participant phone number for add.",
  addParticipantTarget: "add participant {target}",
  useEditOff: "Use edit on or edit off.",
  verbParticipantTarget: "{verb} participant {target}",
  allowedGroupActionsInfo: "Allowed group actions: info, add, link, revoke, open, close, rename, description, announce, edit, remove, promote, demote.",
  renameChannelNext: "rename channel to \"{next}\"",
  changeChannelDescription: "change the channel description",
  reactionModeMustBe: "Reaction mode must be all, followers, or none.",
  setChannelReactionsMode: "set channel reactions to {mode}",
  allowedChannelActionsInfo: "Allowed channel actions: info, rename, description, reactions. Delete and ownership-transfer actions are intentionally unavailable.",
  nameIdJidMembers: `*{name}*
ID: {jid}
Members: {members}
Description: {description}
Messages admin-only: {announce}
Info edits admin-only: {restrict}`,
  nameIdJidDescription: `*{name}*
ID: {jid}
Description: {description}
Your role: {admin_role}`,
  useExactParticipantPhone: "Use an exact participant phone number or JID that is currently in this group.",
  connectedBotAccountCannot: "The connected bot account cannot change its own group role.",
  groupOwnerSuperadminProtected: "The group owner/superadmin is protected from this action.",
  participantAlreadyAdmin: "That participant is already an admin.",
  participantNotAdmin: "That participant is not an admin.",
  completedSummaryName: "Completed: *{summary}* for *{name}*.",
  description: "Privately inspect and manage groups/channels with explicit owner commands and admin verification.",
  controlActionsAreRestricted: "Control actions are restricted to the configured WhatsApp owner.",
  unclosedQuotePutGroup: "Unclosed quote. Put group or channel names with spaces in quotes.",
  groupsUseAictlHere: "In groups, use `.aictl here …` to inspect or manage only this group. Group/channel inventory and remote controls remain DM-only.",
  currentGroupControl: "*Current-group control*",
  onlyConfiguredOwnerCan: "Only the configured owner can use these commands. Actions run immediately after bot-admin verification.",
  privateWhatsappControl: "*Private WhatsApp control*",
  onlyConfiguredOwnerCan2: "Only the configured owner can use these commands. Actions run immediately after bot-admin verification. Channel inventory means channels this account follows; it is not a directory of every public channel.",
  aictlHereWorksOnly: "`.aictl here …` works only inside the group you want to inspect or manage.",
  usePrefixAictlHere: "Use {prefix}aictl here info or {prefix}aictl here <action> <value>.",
  participatingGroups: "Participating groups",
  followedChannels: "Followed channels",
  couldNotReadParticipating: "Could not read participating groups: {error}",
  couldNotReadFollowed: "Could not read followed channels: {error}",
  unknownControlCommandUse: "Unknown control command. Use {prefix}aictl help.",
  controlRequestBlockedError: "Control request blocked: {error}",
  helpGroupLines: "{prefix}aictl here info\n{prefix}aictl here rename \"new name\"\n{prefix}aictl here description \"text\"\n{prefix}aictl here announce on|off\n{prefix}aictl here edit on|off\n{prefix}aictl here add|promote|demote|remove <phone/JID>\n{prefix}aictl here open|close|link|revoke",
  helpPrivateLines: "{prefix}aictl groups [page]\n{prefix}aictl channels [page]\n{prefix}aictl group \"exact group name\" info\n{prefix}aictl group \"exact group name\" rename \"new name\"\n{prefix}aictl group \"exact group name\" description \"text\"\n{prefix}aictl group \"exact group name\" announce on|off\n{prefix}aictl group \"exact group name\" edit on|off\n{prefix}aictl group \"exact group name\" add|promote|demote|remove <phone/JID>\n{prefix}aictl group \"exact group name\" open|close|link|revoke\n{prefix}aictl channel \"exact followed channel name\" info\n{prefix}aictl channel \"exact followed channel name\" rename|description|reactions <value>",
  membersCount: " • {count} members",
  pageOf: " • page {page}/{pages}",
  unavailableNote: "\nUnavailable: {status}",
  noEntriesFound: "No entries found.",
  nextPageNote: "\n\nNext page: {prefix}aictl {kind} {page}",
  labelNewGroupName: "new group name",
  labelNewGroupDescription: "new group description",
  labelParticipantNumber: "participant phone number",
  labelParticipantJid: "exact participant JID or phone number",
  labelNewChannelName: "new channel name",
  labelNewChannelDescription: "new channel description",
};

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
    return { error: fill(TEXT.moreThanOneLabel, { label: label, list: matches.map((item) => `${item.name} — ${item.jid}`).join('\n') }) };
  }
  return { error: fill(TEXT.noLabelMatchedExactly, { label: label, channels: label === 'group' ? 'groups' : 'channels' }) };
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
  if (!botParticipant) throw new Error(TEXT.couldNotMatchBot);
  const role = botParticipant.admin;
  if (!(role === true || ['admin', 'superadmin'].includes(String(role || '').toLowerCase()))) {
    throw new Error(TEXT.whatsappCurrentlyListsConnected);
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
    throw new Error(TEXT.connectionDoesNotExpose);
  }
  const metadata = await sock.newsletterMetadata('jid', jid);
  if (!channelRole(metadata, sock)) {
    throw new Error(TEXT.channelApiDidNot);
  }
  return metadata;
}

function pageReply(records, pageInput, label, errors, prefix) {
  const count = records.length;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const page = Math.max(1, Math.min(pages, Number.parseInt(pageInput, 10) || 1));
  const start = (page - 1) * PAGE_SIZE;
  const lines = records.slice(start, start + PAGE_SIZE).map((record, index) =>
    fill(TEXT.indexNameJidValue, { index: start + index + 1, name: record.name, jid: record.jid, value: record.memberCount != null ? fill(TEXT.membersCount, { count: record.memberCount }) : '' })
  );
  const status = errors ? Object.entries(errors).filter(([, error]) => error).map(([key]) => key).join(', ') : '';
  return fill(TEXT.labelCountFoundValue, { label: label, count: count, pageNote: pages > 1 ? fill(TEXT.pageOf, { page: page, pages: pages }) : '', unavailableNote: status ? fill(TEXT.unavailableNote, { status: status }) : '', list: lines.join('\n\n') || TEXT.noEntriesFound, nextPageNote: pages > 1 ? fill(TEXT.nextPageNote, { prefix: prefix, kind: label === 'Participating groups' ? 'groups' : 'channels', page: Math.min(page + 1, pages) }) : '' });
}

function cleanValue(value, label, maxLength) {
  const result = String(value || '').trim();
  if (!result) throw new Error(fill(TEXT.provideLabel, { label: label }));
  if (result.length > maxLength) throw new Error(fill(TEXT.labelMustBeMax, { label: label, maxLength: maxLength }));
  return result;
}

function groupMutation(action, value) {
  const verb = String(action || '').toLowerCase();
  if (['rename', 'name', 'set-name'].includes(verb)) {
    const next = cleanValue(value, TEXT.labelNewGroupName, 100);
    return { kind: 'group-name', value: next, summary: fill(TEXT.renameGroupNext, { next: next }) };
  }
  if (['description', 'desc', 'set-description'].includes(verb)) {
    return { kind: 'group-description', value: cleanValue(value, TEXT.labelNewGroupDescription, 500), summary: TEXT.changeGroupDescription };
  }
  if (['announce', 'mute', 'unmute', 'open', 'close'].includes(verb)) {
    const mode = ['mute', 'close'].includes(verb) ? 'on' : ['unmute', 'open'].includes(verb) ? 'off' : String(value || '').toLowerCase();
    if (!['on', 'off'].includes(mode)) throw new Error(TEXT.useAnnounceOff);
    return { kind: 'group-announcement', value: mode === 'on', summary: fill(TEXT.actionTheGroup, { action: mode === 'on' ? 'restrict messages to admins in' : 'allow all members to message in' }) };
  }
  if (['link', 'invite'].includes(verb)) return { kind: 'group-link', summary: TEXT.showGroupInviteLink };
  if (['revoke', 'reset-link', 'resetlink'].includes(verb)) return { kind: 'group-revoke-link', summary: TEXT.revokeResetGroupInvite };
  if (['add', 'invite-member'].includes(verb)) {
    const target = cleanValue(value, TEXT.labelParticipantNumber, 40);
    if (!digits(target)) throw new Error(TEXT.provideParticipantPhoneNumber);
    return { kind: 'group-add', target: digits(target), summary: fill(TEXT.addParticipantTarget, { target: digits(target) }) };
  }
  if (['edit', 'lock-info'].includes(verb)) {
    const mode = String(value || '').toLowerCase();
    if (!['on', 'off'].includes(mode)) throw new Error(TEXT.useEditOff);
    return { kind: 'group-edit', value: mode === 'on', summary: fill(TEXT.actionTheGroup, { action: mode === 'on' ? 'restrict group-info edits to admins in' : 'allow members to edit info in' }) };
  }
  if (['remove', 'promote', 'demote'].includes(verb)) {
    const target = cleanValue(value, TEXT.labelParticipantJid, 100);
    return { kind: `group-${verb}`, target, summary: fill(TEXT.verbParticipantTarget, { verb: verb, target: target }) };
  }
  throw new Error(TEXT.allowedGroupActionsInfo);
}

function channelMutation(action, value) {
  const verb = String(action || '').toLowerCase();
  if (['rename', 'name', 'set-name'].includes(verb)) {
    const next = cleanValue(value, TEXT.labelNewChannelName, 100);
    return { kind: 'channel-name', value: next, summary: fill(TEXT.renameChannelNext, { next: next }) };
  }
  if (['description', 'desc', 'set-description'].includes(verb)) {
    const next = cleanValue(value, TEXT.labelNewChannelDescription, 500);
    return { kind: 'channel-description', value: next, summary: TEXT.changeChannelDescription };
  }
  if (['reactions', 'reaction-mode'].includes(verb)) {
    const mode = String(value || '').toLowerCase();
    if (!['all', 'followers', 'none'].includes(mode)) throw new Error(TEXT.reactionModeMustBe);
    return { kind: 'channel-reactions', value: mode, summary: fill(TEXT.setChannelReactionsMode, { mode: mode }) };
  }
  throw new Error(TEXT.allowedChannelActionsInfo);
}

async function inspectGroup(sock, group) {
  const metadata = await sock.groupMetadata(group.jid);
  return fill(TEXT.nameIdJidMembers, { name: metadata.subject || group.name, jid: group.jid, members: metadata.participants?.length ?? 'unknown', description: (metadata.desc || 'None').slice(0, 300), announce: metadata.announce ? 'yes' : 'no', restrict: metadata.restrict ? 'yes' : 'no' });
}

async function inspectChannel(sock, channel) {
  const raw = typeof sock.newsletterMetadata === 'function'
    ? await sock.newsletterMetadata('jid', channel.jid)
    : null;
  const metadata = unwrap(raw) || {};
  const viewer = metadata.viewer_metadata || metadata.viewerMetadata || {};
  return fill(TEXT.nameIdJidDescription, { name: channel.name, jid: channel.jid, description: (channel.description || '').slice(0, 300) || 'None', admin_role: String(viewer.role || viewer.admin_role || 'not reported') });
}

async function executeGroupMutation(sock, group, mutation) {
  const metadata = await requireGroupBotAdmin(sock, group.jid);
  if (mutation.kind === 'group-add') {
    await sock.groupParticipantsUpdate(group.jid, [`${mutation.target}@s.whatsapp.net`], 'add');
  } else if (mutation.kind === 'group-link') {
    const code = await sock.groupInviteCode(group.jid);
    return `Group invite link: https://chat.whatsapp.com/${code}`;
  } else if (mutation.kind === 'group-revoke-link') {
    await sock.groupRevokeInvite(group.jid);
  } else if (['group-remove', 'group-promote', 'group-demote'].includes(mutation.kind)) {
    const target = participantByTarget(metadata.participants || [], mutation.target);
    if (!target) throw new Error(TEXT.useExactParticipantPhone);
    if (sameAccount(target.id || target.jid, sock.user?.id)) throw new Error(TEXT.connectedBotAccountCannot);
    if (target.admin === 'superadmin') throw new Error(TEXT.groupOwnerSuperadminProtected);
    if (mutation.kind === 'group-remove') await sock.groupParticipantsUpdate(group.jid, [target.id || target.jid], 'remove');
    if (mutation.kind === 'group-promote') {
      if (target.admin) throw new Error(TEXT.participantAlreadyAdmin);
      await sock.groupParticipantsUpdate(group.jid, [target.id || target.jid], 'promote');
    }
    if (mutation.kind === 'group-demote') {
      if (!target.admin) throw new Error(TEXT.participantNotAdmin);
      await sock.groupParticipantsUpdate(group.jid, [target.id || target.jid], 'demote');
    }
  } else if (mutation.kind === 'group-name') {
    await sock.groupUpdateSubject(group.jid, mutation.value);
  } else if (mutation.kind === 'group-description') {
    await sock.groupUpdateDescription(group.jid, mutation.value);
  } else if (mutation.kind === 'group-announcement') {
    await sock.groupSettingUpdate(group.jid, mutation.value ? 'announcement' : 'not_announcement');
  } else if (mutation.kind === 'group-edit') {
    await sock.groupSettingUpdate(group.jid, mutation.value ? 'locked' : 'unlocked');
  }
  clearWhatsAppInventoryCache(sock);
  return fill(TEXT.completedSummaryName, { summary: mutation.summary, name: group.name });
}

async function executeChannelMutation(sock, channel, mutation) {
  await requireChannelAdmin(sock, channel.jid);
  if (mutation.kind === 'channel-name') await sock.newsletterUpdateName(channel.jid, mutation.value);
  else if (mutation.kind === 'channel-description') await sock.newsletterUpdateDescription(channel.jid, mutation.value);
  else if (mutation.kind === 'channel-reactions') await sock.newsletterReactionMode(channel.jid, mutation.value);
  clearWhatsAppInventoryCache(sock);
  return fill(TEXT.completedSummaryName, { summary: mutation.summary, name: channel.name });
}

export default {
  name: 'aictl',
  aliases: ['aiadmin', 'chatadmin'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    if (!(await m.isOwner)) return m.reply(TEXT.controlActionsAreRestricted);
    const tokens = parseTokens(args.join(' '));
    if (!tokens) return m.reply(TEXT.unclosedQuotePutGroup);
    const [surface, target, action, ...rest] = tokens;
    const command = String(surface || 'help').toLowerCase();
    if (m.isGroup && !['here', 'help', '?'].includes(command)) {
      return m.reply(TEXT.groupsUseAictlHere);
    }

    try {
      if (command === 'help' || command === '?') {
        if (m.isGroup) {
          return m.reply([
            TEXT.currentGroupControl,
            fill(TEXT.helpGroupLines, { prefix: p }),
            '',
            TEXT.onlyConfiguredOwnerCan,
          ].join('\n'));
        }
        return m.reply([
          TEXT.privateWhatsappControl,
          fill(TEXT.helpPrivateLines, { prefix: p }),
          '',
          TEXT.onlyConfiguredOwnerCan2,
        ].join('\n'));
      }

      if (command === 'here') {
        if (!m.isGroup) throw new Error(TEXT.aictlHereWorksOnly);
        const verb = String(target || '').toLowerCase();
        if (!verb) throw new Error(fill(TEXT.usePrefixAictlHere, { prefix: p }));
        const metadata = await sock.groupMetadata(m.from);
        const group = { jid: m.from, name: metadata.subject || m.from };
        if (verb === 'info') return m.reply(await inspectGroup(sock, group));
        const mutation = groupMutation(verb, [action, ...rest].filter(Boolean).join(' '));
        return m.reply(await executeGroupMutation(sock, group, mutation));
      }

      const inventory = await getWhatsAppInventory(sock);
      if (command === 'groups') return m.reply(pageReply(inventory.groups, target, TEXT.participatingGroups, { error: inventory.errors.groups }, p));
      if (command === 'channels') return m.reply(pageReply(channelRecords(inventory), target, TEXT.followedChannels, { error: inventory.errors.channels }, p));

      if (command === 'group') {
        if (inventory.errors.groups) throw new Error(fill(TEXT.couldNotReadParticipating, { error: inventory.errors.groups }));
        const resolved = findExact(inventory.groups, target, 'group');
        if (resolved.error) throw new Error(resolved.error);
        const group = resolved.record;
        if (String(action || '').toLowerCase() === 'info') return m.reply(await inspectGroup(sock, group));
        const mutation = groupMutation(action, rest.join(' '));
        return m.reply(await executeGroupMutation(sock, group, mutation));
      }

      if (command === 'channel') {
        if (inventory.errors.channels) throw new Error(fill(TEXT.couldNotReadFollowed, { error: inventory.errors.channels }));
        const resolved = findExact(channelRecords(inventory), target, 'channel');
        if (resolved.error) throw new Error(resolved.error);
        const channel = resolved.record;
        if (String(action || '').toLowerCase() === 'info') return m.reply(await inspectChannel(sock, channel));
        const mutation = channelMutation(action, rest.join(' '));
        return m.reply(await executeChannelMutation(sock, channel, mutation));
      }

      return m.reply(fill(TEXT.unknownControlCommandUse, { prefix: p }));
    } catch (error) {
      return m.reply(fill(TEXT.controlRequestBlockedError, { error: error.message || error }));
    }
  },
};
