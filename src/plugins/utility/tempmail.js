import capabilities from '../../core/capabilities.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import {
  sendUnifiedRich, productItemCard, markdownText, extWidget,
  followUpPills, singleSection, hScrollSection,
} from '../../lib/vipRichKit.js';
import { createTempMail, getInbox, formatMailTime } from '../../lib/tempServices.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: '📧 Disposable email inboxes. Usage: .tempmail [create|inbox|read]',
  message2: '📧 *TEMP MAIL*\n\nA disposable inbox — receive sign-up mails without your real email.\n\n`{prefix}tempmail create` — new address\n`{prefix}tempmail inbox` — check for mail\n`{prefix}tempmail read <n>` — read a message\n\n{activeAddress}',
  message3: '{botName} TEMP MAIL',
  failed: 'Could not create an inbox: {error}',
  message4: '{botName} Temp Mail',
  message5: '📧 Disposable inbox ready',
  title: '📧 Temp Mail Created',
  message6: 'Active now',
  message7: '✅ *Your disposable inbox is ready*\n\nUse it for sign-ups, verifications, one-off downloads — anything you don\'t want tied to your real email.\n\n📬 Check for mail: `{prefix}tempmail inbox` · Read: `{prefix}tempmail read <n>`\n\n_Throwaway by design — don\'t use it for anything important._',
  title2: '⚡ Temp Mail',
  label: 'Inbox',
  label2: 'New one',
  title3: '📬 Your inbox',
  message8: 'waiting for mail',
  message9: '📧 *DISPOSABLE INBOX CREATED*\n\n📬 *{email}*\n\nUse it for sign-ups — check what arrives with `{prefix}tempmail inbox`.\n\n_Throwaway by design — don\'t use it for anything important._',
  empty2: 'No active address yet — create one first: `{prefix}tempmail create`',
  failed2: 'Could not check the inbox: {error}',
  message10: '📭 *Inbox empty* — nothing has arrived at {email} yet. Check again with `{prefix}tempmail inbox`.',
  message11: '📧 *{value}.* {value2}{from}\n🕐 {value3} · `{prefix}tempmail read {value}`',
  message12: '📬 Inbox — {length} message{value}',
  empty3: 'No new mail',
  message13: '{length} message{value}',
  message14: 'read: {prefix}tempmail read {value}',
  label3: 'Refresh',
  label4: 'New address',
  message15: '📭 *Inbox empty*\n\n> {email}\n\nNothing yet — check again later with `{prefix}tempmail inbox`.',
  message16: '📧 *{value}. {value2}*\nFrom: {from} · {value3}\n{value4}',
  message17: '📬 *INBOX — {length} message{value}*\n> {email}\n\n{txt}\n\n_Full text:_ `{prefix}tempmail read <n>`',
  empty4: 'No active address — `{prefix}tempmail create` first.',
  usage: 'Usage: `{prefix}tempmail read <n>` — message number from `{prefix}tempmail inbox`.',
  empty5: 'No message {n} — the inbox has {result}.',
  message18: '📧 *{value}*\nFrom: *{from}*\n🕐 {value2}\n\n{value3}',
  usage2: 'Usage: `{prefix}tempmail [create|inbox|read <n>]`',
  message: '📬 Your active address: *{tempmail}*',
  empty: '_No address yet — `{prefix}tempmail create` first._',
  noSubject: 'No subject',
  noBody: '_(no body)',
  emptyBody: '_(empty body)_',
};

const BRAND_IMAGE = 'https://res.cloudinary.com/di2a9lenz/image/upload/v1786909227/omegatech_ai_media/upload-1786909226872.jpg';

export default {
  name: 'tempmail',
  aliases: ['tmpmail', 'tmp'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 4000,

  execute: async ({ m, sock, db, args, prefix }) => {
    const p = prefix || '.';
    const action = args[0]?.toLowerCase();
    const user = db.getUser(m.sender);

    await withReactionStatus(m, async () => {
      if (!action) {
        return await m.reply.info(
          fill(TEXT.message2, { prefix: p, activeAddress: (user.tempmail
            ? fill(TEXT.message, { tempmail: user.tempmail })
            : fill(TEXT.empty, { prefix: p })) }),
          fill(TEXT.message3, { botName: brand.name })
        );
      }

      if (action === 'create' || action === 'new') {
        const result = await createTempMail();
        if (!result.ok) {
          return await m.reply.error(fill(TEXT.failed, { error: result.error }));
        }
        user.tempmail = result.email;
        db.save();

        const email = result.email;

        if (capabilities.richResponse) {
          try {
            await sendUnifiedRich(sock, m.from, {
              disclaimer: fill(TEXT.message4, { botName: brand.name }),
              submessages: [{ messageType: 2, messageText: TEXT.message5 }],
              sections: [
                singleSection(productItemCard({
                  title: TEXT.title,
                  brand: 'NEXORA',
                  price: TEXT.message6,
                  productUrl: 'https://temp-mail.io',
                  imageUrl: BRAND_IMAGE,
                })),
                singleSection(markdownText(
                  fill(TEXT.message7, { prefix: p })
                )),
                hScrollSection([
                  extWidget({
                    title: TEXT.title2,
                    ctas: [
                      { label: TEXT.label, toast: `${p}tempmail inbox`, toolCallId: '00' },
                      { label: TEXT.label2, toast: `${p}tempmail create`, toolCallId: '01' },
                    ],
                  }),
                  ...followUpPills(['T', 'E', 'M', 'P']),
                  productItemCard({ title: TEXT.title3, brand: 'temp-mail.io', price: TEXT.message8, salePrice: 'disposable' }),
                ]),
              ],
              quoted: m,
            });
            // The card is the presentation — this line is the copyable address.
            return await m.reply(`📬 \`${email}\``);
          } catch (err) {
            console.warn('[tempmail] VIP envelope failed, text fallback:', err.message);
          }
        }

        return await m.reply(
          fill(TEXT.message9, { email, prefix: p })
        );
      }

      if (action === 'inbox' || action === 'check') {
        const email = user.tempmail;
        if (!email) {
          return await m.reply.warn(fill(TEXT.empty2, { prefix: p }));
        }
        const result = await getInbox(email);
        if (!result.ok) {
          return await m.reply.error(fill(TEXT.failed2, { error: result.error }));
        }
        const msgs = result.messages;

        if (capabilities.richResponse) {
          try {
            const listTxt = msgs.length === 0
              ? fill(TEXT.message10, { email, prefix: p })
              : msgs.map((msg, i) =>
                  fill(TEXT.message11, { value: i + 1, value2: msg.subject ? `*${msg.subject}* — ` : '', from: msg.from, value3: formatMailTime(msg.created_at), prefix: p, value: i + 1 })
                ).join('\n\n');

            await sendUnifiedRich(sock, m.from, {
              disclaimer: fill(TEXT.message4, { botName: brand.name }),
              submessages: [{ messageType: 2, messageText: fill(TEXT.message12, { length: msgs.length, value: msgs.length === 1 ? '' : 's' }) }],
              sections: [
                singleSection(productItemCard({
                  title: `📬 ${email}`,
                  brand: 'temp-mail.io',
                  price: msgs.length === 0 ? TEXT.empty3 : fill(TEXT.message13, { length: msgs.length, value: msgs.length === 1 ? '' : 's' }),
                  imageUrl: BRAND_IMAGE,
                })),
                singleSection(markdownText(listTxt)),
                ...(msgs.length > 0
                  ? [hScrollSection([
                      ...msgs.slice(0, 6).map((msg, i) =>
                        productItemCard({
                          title: String(msg.subject || 'No subject').slice(0, 60),
                          brand: String(msg.from || 'unknown').slice(0, 30),
                          price: formatMailTime(msg.created_at),
                          salePrice: fill(TEXT.message14, { value: i + 1, prefix: p }),
                        })),
                      extWidget({
                        title: TEXT.title2,
                        ctas: [
                          { label: TEXT.label3, toast: `${p}tempmail inbox`, toolCallId: '00' },
                          { label: TEXT.label4, toast: `${p}tempmail create`, toolCallId: '01' },
                        ],
                      }),
                    ])]
                  : []),
              ],
              quoted: m,
            });
            return;
          } catch (err) {
            console.warn('[tempmail] VIP envelope failed, text fallback:', err.message);
          }
        }

        if (msgs.length === 0) {
          return await m.reply(fill(TEXT.message15, { email, prefix: p }));
        }
        const txt = msgs.map((msg, i) =>
          fill(TEXT.message16, { value: i + 1, value2: msg.subject || TEXT.noSubject, from: msg.from, value3: formatMailTime(msg.created_at), value4: (msg.body_text || '').substring(0, 400) || TEXT.noBody })
        ).join('\n\n');
        return await m.reply(
          fill(TEXT.message17, { length: msgs.length, value: msgs.length === 1 ? '' : 's', email, txt, prefix: p })
        );
      }

      if (action === 'read') {
        const email = user.tempmail;
        const n = parseInt(args[1], 10);
        if (!email) return await m.reply.warn(fill(TEXT.empty4, { prefix: p }));
        if (!Number.isInteger(n) || n < 1) return await m.reply.warn(fill(TEXT.usage, { prefix: p }));

        const result = await getInbox(email);
        if (!result.ok) return await m.reply.error(fill(TEXT.failed2, { error: result.error }));
        const msg = result.messages[n - 1];
        if (!msg) return await m.reply.warn(fill(TEXT.empty5, { n, result: result.messages.length }));

        return await m.reply(
          fill(TEXT.message18, { value: msg.subject || TEXT.noSubject, from: msg.from, value2: formatMailTime(msg.created_at), value3: `${msg.body_text || TEXT.emptyBody}`.slice(0, 3800) })
        );
      }

      return await m.reply.info(
        fill(TEXT.usage2, { prefix: p }),
        fill(TEXT.message3, { botName: brand.name })
      );
    });
  },
};
