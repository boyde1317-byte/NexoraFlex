/**
 * label.js — .label — the bot's own member tag in a group.
 *
 * A group member tag is not a group setting; it rides as a protocol message:
 * `protocolMessage.type = GROUP_MEMBER_LABEL_CHANGE (30)` carrying
 * `memberLabel { label, labelTimestamp }`, relayed with a `meta` node whose
 * `appdata` is `member_tag` so the server treats it as a tag change rather than
 * a plain protocol message.
 *
 * Only the bot's own label can be set this way — the message is authored by the
 * bot, so there is no target member.
 *
 * Usage (owner, in a group):
 *   .label Lynna            set the tag
 *   .label Lynna --admin    tag plus the admin badge (needs proto support)
 *   .label --admin          badge only, empty tag
 *   .label remove            clear the tag (also: delete, del, off, reset)
 *
 * Badge note: the admin badge is `memberLabel.showAdminBadge`. The Baileys
 * proto this repo pins only defines `label` and `labelTimestamp`, so the field
 * is dropped on the way out; the command still sets the tag and says so.
 */
import { proto } from 'baileys';

const MAX_LABEL = 30;
const INVALID_CHARS = /[^\p{L}\p{N} ]/gu;
const ADMIN_FLAG = /(^|\s)--admin(?=\s|$)/gi;
const CLEAR_FLAG = /(^|\s)--clear(?=\s|$)/gi;
const DELETE_WORDS = /^(remove|delete|del|off|reset|clear)$/i;

/** GROUP_MEMBER_LABEL_CHANGE in WAProto. */
const LABEL_CHANGE_TYPE = proto?.Message?.ProtocolMessage?.Type?.GROUP_MEMBER_LABEL_CHANGE ?? 30;

/** Whether the pinned proto can carry the admin badge at all. */
export const BADGE_SUPPORTED = (() => {
  try {
    const probe = proto.MemberLabel?.fromObject({ label: '', showAdminBadge: true });
    return probe?.showAdminBadge === true;
  } catch {
    return false;
  }
})();

/** Letters, digits and single spaces; links and symbols stripped; 30 chars max. */
export const cleanLabel = (value) => String(value || '')
  .replace(/https?:\/\/\S+/gi, '')
  .replace(INVALID_CHARS, '')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, MAX_LABEL)
  .trim();

/**
 * Pure payload builder, kept separate so the proto shape is assertable offline.
 *
 * @param {object} opts
 * @param {string} opts.label          Tag text ('' clears it)
 * @param {boolean} [opts.admin]       Request the admin badge
 * @param {boolean} [opts.deleting]    Clearing an existing tag
 */
export function buildLabelMessage({ label = '', admin = false, deleting = false } = {}) {
  const memberLabel = {
    label: String(label || ''),
    labelTimestamp: Math.floor(Date.now() / 1000),
  };
  if (admin) memberLabel.showAdminBadge = true;

  return {
    message: proto.Message.fromObject({
      protocolMessage: { type: LABEL_CHANGE_TYPE, memberLabel },
    }),
    additionalNodes: [{
      tag: 'meta',
      attrs: { tag_reason: deleting ? 'user_delete' : 'user_update', appdata: 'member_tag' },
    }],
  };
}

export default {
  name: 'label',
  aliases: ['tag', 'setlabel'],
  category: 'group',
  description: "Set the bot's own member tag in a group. Usage: .label <text> [--admin], .label remove",
  permissions: { groupOnly: true, owner: true },
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = `${prefix || '.'}label`;
    const raw = args.join(' ').trim();

    if (!raw) {
      return await m.reply(
        `*How to use:*\n`
        + `\`${p} <text>\` → set the tag\n`
        + `\`${p} <text> --admin\` → tag plus admin badge\n`
        + `\`${p} --admin\` → badge only, empty tag\n`
        + `\`${p} remove\` → clear the tag\n\n`
        + `Example:\n\`${p} Lynna --admin\``,
      );
    }

    const wantAdmin = ADMIN_FLAG.test(raw);
    ADMIN_FLAG.lastIndex = 0;
    const wantClear = CLEAR_FLAG.test(raw);
    CLEAR_FLAG.lastIndex = 0;

    const rest = raw.replace(ADMIN_FLAG, ' ').replace(CLEAR_FLAG, ' ').trim();
    const deleting = !wantAdmin && (wantClear || DELETE_WORDS.test(rest));
    const label = deleting ? '' : cleanLabel(rest);

    if (!deleting && !label && !wantAdmin) {
      return await m.reply('That tag has nothing usable in it. Letters and numbers only, 30 characters max, no links or symbols.');
    }

    // Badge-only request: an empty label here would CLEAR the current tag, so
    // refuse instead of silently wiping it — and say why when the proto cannot
    // carry the badge anyway.
    if (!deleting && !label && wantAdmin) {
      return await m.reply(
        BADGE_SUPPORTED
          ? 'Give the badge request some text too, or use `.label remove` to clear the tag.'
          : 'The admin badge needs a newer Baileys proto than the one pinned here, so there is nothing to send. Add text to set a tag, or `.label remove` to clear it.',
      );
    }

    try {
      const { message, additionalNodes } = buildLabelMessage({ label, admin: wantAdmin, deleting });

      if (!message.protocolMessage?.memberLabel) {
        throw new Error('this Baileys proto has no memberLabel field');
      }

      await sock.relayMessage(m.from, message, { additionalNodes });
      await m.react(deleting ? '🗑️' : '🏷️').catch(() => {});

      const notes = [];
      if (wantAdmin && !BADGE_SUPPORTED) {
        notes.push('The admin badge needs a newer Baileys proto than the one pinned here, so only the tag was set.');
      }
      const head = deleting ? 'Tag cleared.' : `Tag set to “${label}”.`;
      return await m.reply(notes.length ? `${head}\n\n${notes.join('\n')}` : head);
    } catch (err) {
      console.error('[label] failed:', err.message);
      await m.react('❌').catch(() => {});
      return await m.reply.error?.(`Could not change the tag: ${err.message}`);
    }
  },
};
