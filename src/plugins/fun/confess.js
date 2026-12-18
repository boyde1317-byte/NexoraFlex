/**
 * @file src/plugins/fun/confess.js
 * .confess <text> — anonymous confessions to the group. The caller's
 * original command message is deleted (needs bot admin) and the bot posts
 * the confession as a numbered card. If the delete fails the user is
 * warned that anonymity isn't guaranteed.
 */

import { db } from '../../database/db.js';
import { commitAction } from '../../economy/actions.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { actionCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Send an anonymous confession to the group. Use: .confess <your confession>",
  sayChestPrefixConfess: "Say it in your chest: *{prefix}confess <text>*",
  titleConfession: "CONFESSION",
  keepUnderCharactersEven: "Keep it under 500 characters — even secrets should be concise.",
  confessErrorError: "Confess error: {error}",
  labelSendOwn: "Send your own",
  labelShipMeter: "Ship meter",
  confessionNumTextValue: "💌 *CONFESSION #{num}*\n\n_\"{text}\"_\n\n{value}\n{footer}",
};

const FOOTER = 'Anonymous via .confess — NEXORA never reveals senders.';

export default {
  name: 'confess',
  aliases: ['confession', 'anonconfess'],
  category: 'fun',
  description: TEXT.description,
  cooldown: 10000,
  groupOnly: true,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    await withReactionStatus(m, async () => {
      try {
        const text = (m.args ?? []).join(' ').trim();
        if (!text) return await m.reply.warn(fill(TEXT.sayChestPrefixConfess, { prefix: (p) }), TEXT.titleConfession);
        if (text.length > 500) return await m.reply.warn(TEXT.keepUnderCharactersEven, TEXT.titleConfession);

        // numbered per group
        const g = db.getGroup(m.from);
        const num = (g.confessCount ?? 0) + 1;

        // try to delete the caller's command for anonymity
        let anonymous = true;
        try {
          await sock.sendMessage(m.from, { delete: m.key });
        } catch {
          anonymous = false;
        }

        // post the confession as the bot
        const caption =
          fill(TEXT.confessionNumTextValue, { num, text, value: ((anonymous
            ? '— *anonymous*\n'
            : '— _anonymity failed (make me admin to delete your message)_\n')), footer: FOOTER });

        try {
          await actionCard(sock, m.from, {
            text: caption,
            footer: FOOTER,
          }, [
            { label: TEXT.labelSendOwn, cmd: `${p}confess` },
            { label: TEXT.labelShipMeter, cmd: `${p}ship` },
          ], { quoted: undefined });
        } catch (_) {
          await sock.sendMessage(m.from, { text: caption }).catch(() => {});
        }

        // bookkeeping
        db.setGroup(m.from, { ...g, confessCount: num });
        const u = db.getUser(m.sender);
        const stats = { confesses: (u.stats?.confesses ?? 0) + 1 };
        const { lines } = commitAction(m.sender, { coinsDelta: 10, xp: 5, stats });

        // achievement toasts (sent privately so the sender stays anonymous)
        if (lines.length) {
          for (const line of lines) {
            await sock.sendMessage(m.sender, { text: line }).catch(() => {});
          }
        }
      } catch (e) {
        await m.reply.error(fill(TEXT.confessErrorError, { error: (e.message) }));
      }
    });
  },
};
