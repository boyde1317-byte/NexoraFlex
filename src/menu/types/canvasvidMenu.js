// Menu 7 (canvasGlassNative): canvas video header + native-flow picker.
import crypto from 'node:crypto';
import { prepareWAMessageMedia } from 'baileys';
import { buildTextMenu } from '../formatter.js';
import canvasvid from '../../plugins/general/canvasvid.js';
import brand from '../../../config/brand.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Canvas video plus native-flow command menu with live categories',
  oneCommand: '{count} command',
  manyCommands: '{count} commands',
  user: 'User',
  greeting: 'Hi {name}...!!',
  whatsappBot: 'WhatsApp Bot',
  commandMenu: 'Command menu',
  highlight: '{botName} menu 7',
};

const escapePrefix = (prefix) => String(prefix || '.');

function categoryRows(menuData) {
  const prefix = escapePrefix(menuData?.prefix);
  return Object.entries(menuData?.categories || {})
    .filter(([, commands]) => Array.isArray(commands) && commands.length)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 40)
    .map(([category, commands]) => ({
      title: String(category).toUpperCase().slice(0, 24),
      description: fill(commands.length === 1 ? TEXT.oneCommand : TEXT.manyCommands, { count: commands.length }),
      id: `${prefix}help ${category}`,
    }));
}

const canvasvidMenu = {
  id: 7,
  name: 'canvasGlassNative',
  description: TEXT.description,
  supportedMessages: ['videoMessage', 'interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const prefix = escapePrefix(menuData?.prefix);
    const rows = categoryRows(menuData);
    const secret = crypto.randomBytes(32);
    const stanzaId = m.key?.id || crypto.randomBytes(12).toString('hex').toUpperCase();
    const displayName = String(m.pushName || TEXT.user).trim().slice(0, 24);
    const senderNumber = String(m.senderPn || m.sender || '').split('@')[0].replace(/\D/g, '');
    const menuTimeZone = process.env.CANVAS_MENU_TIMEZONE || 'Africa/Accra';

    // Render first, upload into the header: one message, not two.
    const canvasResult = await canvasvid.execute({
      sock,
      m,
      jid: m.from,
      body: `${prefix}canvasvid`,
      args: [],
      prefix,
      config: {
        prefix: [prefix],
        botName: menuData?.botName,
        namaBot: menuData?.botName,
        fotoMenu: menuData?.fotoMenu,
      },
      isOwner: false,
      menuMode: true,
      menuData,
      returnVideo: true,
      canvasOptions: {
        nama: displayName,
        idText: senderNumber || String(menuData?.botName || brand.name).slice(0, 16),
        badge: String(menuData?.botName || brand.name).slice(0, 7),
        sapaan: fill(TEXT.greeting, { name: displayName.toUpperCase() }),
        jpText: 'ネクソラ',
        songTitle: String(menuData?.botName || brand.name),
        songArtist: String(menuData?.ownerName || TEXT.whatsappBot),
        timeZone: menuTimeZone,
      },
    });

    let headerVideo = null;
    if (canvasResult?.video) {
      try {
        ({ videoMessage: headerVideo } = await prepareWAMessageMedia(
          {
            video: canvasResult.video,
            gifPlayback: canvasResult.gifPlayback,
            mimetype: 'video/mp4',
          },
          { upload: sock.waUploadToServer },
        ));
      } catch (err) {
        console.warn('[MENU 7] Canvas header upload failed; sending interactive card without media:', err.message || err);
      }
    }

    const payload = {
      viewOnceMessage: {
        message: {
          messageContextInfo: { messageSecret: secret },
          interactiveMessage: {
            header: headerVideo
              ? { videoMessage: headerVideo, hasMediaAttachment: true }
              : { title: String(menuData?.botName || brand.name), hasMediaAttachment: false },
            body: {
              text: fill(strings.menu.welcomeToBot, { botName: menuData?.botName || brand.name, count: menuData?.totalCommands || 0 }),
            },
            footer: {
              text: `${strings.menu.chooseCategory}\n${strings.menu.prefix}: ${prefix}`,
              hasMediaAttachment: false,
            },
            nativeFlowMessage: {
              buttons: [
                {
                  name: 'single_select',
                  buttonParamsJson: JSON.stringify({
                    icon: 'DOCUMENT',
                    title: TEXT.commandMenu.toUpperCase(),
                    sections: [{
                      title: strings.menu.categories.toUpperCase(),
                      highlight_label: fill(TEXT.highlight, { botName: menuData?.botName || brand.name }).toUpperCase(),
                      rows,
                    }],
                  }),
                },
                {
                  name: 'quick_reply',
                  buttonParamsJson: JSON.stringify({
                    display_text: strings.menu.allCommands.toUpperCase(),
                    id: `${prefix}fulltext`,
                  }),
                },
              ],
              messageParamsJson: '{}',
              messageVersion: 1,
            },
            contextInfo: {
              stanzaId,
              participant: m.sender,
              quotedMessage: { conversation: `${prefix}menu` },
              remoteJid: 'status@broadcast',
              mentionedJid: m.sender ? [m.sender] : [],
              forwardingScore: 999,
              isForwarded: true,
              expiration: 604800,
              disappearingMode: { initiator: 0 },
            },
          },
        },
      },
    };

    try {
      await sock.relayMessage(m.from, payload, {
        additionalNodes: [{
          tag: 'biz',
          attrs: {},
          content: [{
            tag: 'interactive',
            attrs: { type: 'native_flow', v: '1' },
            content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
          }],
        }],
      });
    } catch (err) {
      console.warn('[MENU 7] Native-flow relay failed; using text fallback:', err.message || err);
      await m.reply(buildTextMenu(menuData));
    }
  },
};

export default canvasvidMenu;
