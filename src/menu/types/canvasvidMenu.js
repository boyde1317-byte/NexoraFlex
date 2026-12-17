/**
 * Menu 7 — native-flow command menu.
 *
 * Uses the same viewOnce/interactiveMessage envelope as the supplied payload,
 * but builds the category rows from Nexora's live command registry.
 */
import crypto from 'node:crypto';
import { prepareWAMessageMedia } from 'baileys';
import { buildTextMenu } from '../formatter.js';
import canvasvid from '../../plugins/general/canvasvid.js';

const escapePrefix = (prefix) => String(prefix || '.');

function categoryRows(menuData) {
  const prefix = escapePrefix(menuData?.prefix);
  return Object.entries(menuData?.categories || {})
    .filter(([, commands]) => Array.isArray(commands) && commands.length)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 40)
    .map(([category, commands]) => ({
      title: String(category).toUpperCase().slice(0, 24),
      description: `${commands.length} command${commands.length === 1 ? '' : 's'}`,
      id: `${prefix}help ${category}`,
    }));
}

const canvasvidMenu = {
  id: 7,
  name: 'canvasGlassNative',
  description: 'Canvas video plus native-flow command menu with live categories',
  supportedMessages: ['videoMessage', 'interactiveMessage', 'nativeFlowMessage'],

  renderer: async ({ sock, m, menuData }) => {
    const prefix = escapePrefix(menuData?.prefix);
    const rows = categoryRows(menuData);
    const secret = crypto.randomBytes(32);
    const stanzaId = m.key?.id || crypto.randomBytes(12).toString('hex').toUpperCase();
    const displayName = String(m.pushName || 'NEXORA USER').trim().slice(0, 24);
    const senderNumber = String(m.senderPn || m.sender || '').split('@')[0].replace(/\D/g, '');
    const menuTimeZone = process.env.CANVAS_MENU_TIMEZONE || 'Africa/Accra';

    // Render the canvas without sending it yet. It is uploaded into the
    // interactive header below so the painted canvas and controls are one
    // WhatsApp message instead of two separate messages.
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
        idText: senderNumber || String(menuData?.botName || 'NEXORA').slice(0, 16),
        badge: String(menuData?.botName || 'NEXORA').slice(0, 7),
        sapaan: `HI ${displayName.toUpperCase()}...!!`,
        jpText: 'ネクソラ',
        songTitle: String(menuData?.botName || 'NEXORA MD'),
        songArtist: String(menuData?.ownerName || 'WhatsApp Bot'),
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
              : { title: String(menuData?.botName || 'NEXORA MD'), hasMediaAttachment: false },
            body: {
              text: `Welcome to ${menuData?.botName || 'NEXORA MD'} • ${menuData?.totalCommands || 0} commands`,
            },
            footer: {
              text: `Choose a category below\nPrefix: ${prefix}`,
              hasMediaAttachment: false,
            },
            nativeFlowMessage: {
              buttons: [
                {
                  name: 'single_select',
                  buttonParamsJson: JSON.stringify({
                    icon: 'DOCUMENT',
                    title: 'COMMAND MENU',
                    sections: [{
                      title: 'CATEGORIES',
                      highlight_label: 'NEXORA MENU 7',
                      rows,
                    }],
                  }),
                },
                {
                  name: 'quick_reply',
                  buttonParamsJson: JSON.stringify({
                    display_text: 'ALL COMMANDS',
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
