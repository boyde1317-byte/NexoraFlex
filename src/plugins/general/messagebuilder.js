import { button, legacyButton, listMessage, airich } from '../../lib/messageBuilder.js';
import { annotateWithSticker } from '../../lib/stickerAnnotation.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Message builder demo (button / select / legacy / list / ai).',
  footer: '© {botName}',
  selectBody: '» *{botName}* — picker\n  › single_select works in groups.',
  openMenu: 'Open menu',
  mainSection: 'Main',
  ownerSection: 'Owner',
  menuRow: '☰ Menu',
  menuRowDesc: 'Every command',
  menuRowDescGrouped: 'Every command, grouped',
  pingRow: '📡 Ping',
  pingRowDesc: 'Server stats',
  pingRowDescLatency: 'Latency + server stats',
  creditsRow: '👑 Credits',
  creditsRowDesc: 'Who built this',
  legacyBody: '» *{botName}* — legacy buttons\n  › buttonsMessage RESPONSE.',
  listInGroup: '`listMessage` is rejected by the server in groups — use `{prefix}mb select` there.',
  listTitle: '{botName} — list',
  listBody: 'Pick a command from the list.',
  openList: 'Open list',
  galaxyBody: '» *{botName}*\n  › Every trick menu 19 uses, from the builder.',
  tapRow: 'Tap a row below to explore',
  galaxyTop: '╭───「 {botName} 」───╮',
  galaxyBottom: '╰────────────────────────╯',
  menuButton: 'Menu',
  infoButton: 'Info',
  botSection: 'Bot',
  ownerRow: '👑 Owner',
  ownerRowDesc: 'by {creator}',
  openMaps: '📍 Open in Maps',
  locationTitle: 'Location header',
  locationBody: '» *{botName}* — location header\n  › The map sits above the body, buttons beneath it.',
  hqName: '{botName} HQ',
  hqAddress: 'Accra, Ghana',
  noBanner: 'No banner image available to build the sticker from.',
  aiText: '# {botName}\nChain-built rich reply: markdown, a native table and a code card.',
  codeSample: 'await airich(sock).text(\'# Hi\').send(jid)',
  defaultBody: '» *{botName}* — built with messageBuilder.js\n  › quick_reply, cta_url, cta_copy in one chain.',
  startChatting: '💬 Start chatting',
  copyPrefix: '📋 Copy prefix',
  action: 'Message builder',
  labels: { metric: 'Metric', value: 'Value', plugins: 'Plugins', checks: 'Checks' },
};

export default {
  name: 'mb',
  aliases: ['msgbuilder', 'builder'],
  category: 'general',
  description: TEXT.description,
  cooldown: 3000,

  execute: async ({ sock, m, args, prefix = '.', isGroup }) => {
    const variant = (args?.[0] || 'button').toLowerCase();
    const name = brand.display?.name || brand.name;

    try {
      if (variant === 'select') {
        return await button(sock)
          .body(fill(TEXT.selectBody, { botName: name }))
          .footer(fill(TEXT.footer, { botName: name }))
          .single_select(TEXT.openMenu, [
            {
              title: TEXT.mainSection,
              rows: [
                { id: `${prefix}menu`, title: TEXT.menuRow, description: TEXT.menuRowDescGrouped },
                { id: `${prefix}ping`, title: TEXT.pingRow, description: TEXT.pingRowDescLatency },
              ],
            },
            {
              title: TEXT.ownerSection,
              rows: [{ id: `${prefix}credits`, title: TEXT.creditsRow, description: TEXT.creditsRowDesc }],
            },
          ])
          .send(m.from, { quoted: m });
      }

      if (variant === 'legacy') {
        return await legacyButton(sock)
          .body(fill(TEXT.legacyBody, { botName: name }))
          .footer(fill(TEXT.footer, { botName: name }))
          .button(`${prefix}ping`, TEXT.pingRow)
          .button(`${prefix}menu`, TEXT.menuRow)
          .send(m.from, { quoted: m });
      }

      if (variant === 'list') {
        if (isGroup) {
          return await m.reply.error?.(fill(TEXT.listInGroup, { prefix }));
        }
        return await listMessage(sock)
          .title(fill(TEXT.listTitle, { botName: name }))
          .body(TEXT.listBody)
          .footer(fill(TEXT.footer, { botName: name }))
          .buttonText(TEXT.openList)
          .section(TEXT.mainSection, [
            { id: `${prefix}menu`, title: TEXT.menuRow, description: TEXT.menuRowDesc },
            { id: `${prefix}ping`, title: TEXT.pingRow, description: TEXT.pingRowDesc },
          ])
          .send(m.from, { quoted: m });
      }

      if (variant === 'galaxy') {
        return await button(sock)
          .body(fill(TEXT.galaxyBody, { botName: name }))
          .footer(fill(TEXT.footer, { botName: name }))
          .messageParams({
            limited_time_offer: {
              text: name,
              url: 'https://wa.me/moonson3',
              copy_code: prefix,
              expiration_time: Date.now() + 86400000,
            },
            bottom_sheet: { in_thread_buttons_limit: 0, list_title: name, button_title: ' ' },
            tap_target_configuration: {
              title: name,
              description: TEXT.tapRow,
              canonical_url: 'https://wa.me/moonson3',
              domain: 'wa.me',
              button_index: 0,
            },
          })
          .multiButtonUnlock()
          .galaxy(fill(TEXT.galaxyTop, { botName: name }), '.x7')
          .single_select(
            TEXT.menuButton,
            [
              {
                title: TEXT.mainSection,
                highlight_label: name,
                rows: [
                  { id: `${prefix}menu`, title: TEXT.menuRow, description: TEXT.menuRowDesc },
                  { id: `${prefix}ping`, title: TEXT.pingRow, description: TEXT.pingRowDesc },
                ],
              },
            ],
            { icon: 'DOCUMENT', multi: true }
          )
          .single_select(
            TEXT.infoButton,
            [{ title: TEXT.botSection, rows: [{ id: `${prefix}owner`, title: TEXT.ownerRow, description: fill(TEXT.ownerRowDesc, { creator: brand.creator }) }] }],
            { icon: 'REVIEW', multi: true }
          )
          .cta_url(TEXT.openMaps, 'https://maps.google.com/?q=5.6037,-0.187')
          .galaxy(TEXT.galaxyBottom, `${prefix}menu`)
          .forwarded({ score: 97410 })
          .send(m.from, { quoted: m });
      }

      if (variant === 'location') {
        return await button(sock)
          .title(TEXT.locationTitle)
          .body(fill(TEXT.locationBody, { botName: name }))
          .footer(fill(TEXT.footer, { botName: name }))
          .location({ latitude: 5.6037, longitude: -0.187, name: fill(TEXT.hqName, { botName: brand.name }), address: TEXT.hqAddress })
          .quick_reply(TEXT.menuRow, `${prefix}menu`)
          .cta_url(TEXT.openMaps, 'https://maps.google.com/?q=5.6037,-0.187')
          .send(m.from, { quoted: m });
      }

      if (variant === 'annotate' || variant === 'sticker') {
        // Sticker annotation (associationType 11); unsupported clients show a plain sticker.
        const { imageManager } = await import('../../images/imageManager.js');
        const img = await imageManager.getMenuImage(19);
        if (!img?.buffer) {
          return await m.reply.error?.(TEXT.noBanner);
        }
        const sent = await annotateWithSticker(sock, m.from, {
          parentKey: m.key,
          image: img.buffer,
          quoted: m,
        });
        console.log('[mb] sticker annotation relayed as', sent?.key?.id);
        return sent;
      }

      if (variant === 'ai') {
        return await airich(sock)
          .text(fill(TEXT.aiText, { botName: brand.name }))
          .table([[TEXT.labels.metric, TEXT.labels.value], [TEXT.labels.plugins, '285'], [TEXT.labels.checks, '51']])
          .code('javascript', TEXT.codeSample)
          .suggest([`${prefix}menu`, `${prefix}ping`])
          .footer(fill(TEXT.footer, { botName: name }))
          .send(m.from, { quoted: m });
      }

      return await button(sock)
        .body(fill(TEXT.defaultBody, { botName: name }))
        .footer(fill(TEXT.footer, { botName: name }))
        .quick_reply(TEXT.pingRow, `${prefix}ping`)
        .quick_reply(TEXT.menuRow, `${prefix}menu`)
        .cta_url(TEXT.startChatting, 'https://wa.me/moonson3')
        .cta_copy(TEXT.copyPrefix, prefix)
        .send(m.from, { quoted: m });
    } catch (err) {
      console.error('[mb] Error:', err);
      await m.reply.error?.(fill(strings.common.failedAction, { action: TEXT.action, error: err.message }));
    }
  },
};
