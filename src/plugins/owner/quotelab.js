/**
 * quotelab.js — render-test untested quoted-message types.
 *
 * Usage:
 *   .quotelab list        list probe names
 *   .quotelab <name>      send one probe (e.g. .quotelab invoice)
 *   .quotelab all         send every probe in sequence
 *
 * Each probe relays extendedTextMessage by hand with the type inside
 * contextInfo.quotedMessage. sock.sendMessage({ quoted }) cannot be used:
 * Baileys' getContentType() does not know several of these types and
 * silently replaces the quoted message with {} (see testcallquote.js).
 *
 * Shapes are minimal synthetic bodies — enough for the proto to carry the
 * type on the wire. Whether the client paints a strip is the test.
 */

const PARTICIPANT = '0@s.whatsapp.net';
const REMOTE_JID = 'status@broadcast';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function probes() {
  const now = Math.floor(Date.now() / 1000);
  const note = (text) => ({ extendedTextMessage: { text } });
  const key = { remoteJid: REMOTE_JID, participant: PARTICIPANT, id: 'BAE5QUOTELAB' };
  return {
    invoice: { invoiceMessage: { token: 'NEXORA-TEST', attachmentMimetype: 'application/pdf' } },
    album: { albumMessage: { expectedImageCount: 3, expectedVideoCount: 1 } },
    scheduledcall: { scheduledCallCreationMessage: { scheduledTimestampMs: Date.now() + 86400000, callType: 1, title: 'NEXORA scheduled call', description: 'Quote lab' } },
    bcall: { bcallMessage: { mediaType: 1, sessionId: 'NEXORA-TEST', caption: 'NEXORA broadcast call' } },
    lottie: { lottieStickerMessage: { message: { stickerMessage: { mimetype: 'image/webp', isAnimated: true } } } },
    eventinvite: { eventInviteMessage: { startTime: now + 86400 } },
    spoiler: { spoilerMessage: { message: note('NEXORA spoiler') } },
    question: { questionMessage: { message: note('NEXORA question?') } },
    statusquoted: { statusQuotedMessage: { type: 1 } },
    paymentreminder: { paymentReminderMessage: {} },
    splitpayment: { splitPaymentMessage: {} },
    contactsarray: { contactsArrayMessage: { displayName: 'NEXORA contacts', contacts: [{ displayName: 'NEXORA', vcard: 'BEGIN:VCARD\nVERSION:3.0\nFN:NEXORA\nEND:VCARD' }] } },
    interactive: { interactiveMessage: { body: { text: 'NEXORA interactive quote' }, footer: { text: 'Quote lab' }, nativeFlowMessage: { buttons: [{ name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: 'Tap', id: 'tap' }) }] } } },
    list: { listMessage: { title: 'NEXORA list', description: 'Quote lab', buttonText: 'Open', listType: 1, sections: [{ title: 'Section', rows: [{ title: 'Row', rowId: 'row' }] }] } },
    buttons: { buttonsMessage: { contentText: 'NEXORA buttons quote', footerText: 'Quote lab', headerType: 1, buttons: [{ buttonId: 'tap', buttonText: { displayText: 'Tap' }, type: 1 }] } },
    reaction: { reactionMessage: { key, text: '🔥' } },
    pin: { pinInChatMessage: { key, type: 1 } },
    keep: { keepInChatMessage: { key, keepType: 1 } },
    template: { templateMessage: { hydratedTemplate: { hydratedContentText: 'NEXORA template quote', hydratedFooterText: 'Quote lab' } } },
    sendpayment: { sendPaymentMessage: { noteMessage: note('NEXORA payment') } },
    requestpayment: { requestPaymentMessage: { amount1000: 1000, expiryTimestamp: now + 86400, noteMessage: note('NEXORA request') } },
    sticker: { stickerMessage: { mimetype: 'image/webp', isAnimated: false } },
    documentcaption: { documentWithCaptionMessage: { message: { documentMessage: { mimetype: 'application/pdf', fileName: 'nexora.pdf', caption: 'NEXORA document caption' } } } },
    viewonce: { viewOnceMessage: { message: { imageMessage: { mimetype: 'image/jpeg', caption: 'NEXORA view once' } } } },
    ephemeral: { ephemeralMessage: { message: note('NEXORA ephemeral') } },
    groupstatus: { groupStatusMessage: { message: note('NEXORA group status') } },
    statusmention: { statusMentionMessage: { message: note('NEXORA status mention') } },
    associatedchild: { associatedChildMessage: { message: note('NEXORA child') } },
    pollv2: { pollCreationMessageV2: { name: 'NEXORA poll v2?', options: [{ optionName: 'Yes' }, { optionName: 'No' }], selectableOptionsCount: 1 } },
    botinvoke: { botInvokeMessage: { message: note('NEXORA bot invoke') } },
    placeholder: { placeholderMessage: { type: 1 } },
  };
}

async function sendProbe(sock, jid, name, quotedMessage) {
  const type = Object.keys(quotedMessage)[0];
  return sock.relayMessage(jid, {
    extendedTextMessage: {
      text: `🧪 Quote lab: ${name}\nType: ${type}`,
      contextInfo: {
        stanzaId: 'BAE5' + Math.random().toString(36).slice(2, 10).toUpperCase(),
        participant: PARTICIPANT,
        remoteJid: REMOTE_JID,
        quotedMessage,
      },
    },
  }, {});
}

export default {
  name: 'quotelab',
  aliases: ['qlab'],
  category: 'owner',
  description: 'Render-test untested quoted-message types. Usage: .quotelab list | all | <name>',
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, sock, args }) => {
    const all = probes();
    const names = Object.keys(all);
    const arg = String(args[0] || 'list').toLowerCase();

    if (arg === 'list') {
      return m.reply(`🧪 Quote lab (${names.length} probes)\n\n${names.join(', ')}\n\n.quotelab <name> sends one, .quotelab all sends every probe.`);
    }

    if (arg === 'all') {
      const failed = [];
      for (const name of names) {
        try {
          await sendProbe(sock, m.from, name, all[name]);
        } catch (error) {
          failed.push(`${name}: ${String(error?.message || error).slice(0, 80)}`);
        }
        await sleep(700);
      }
      return m.reply(failed.length
        ? `🧪 Quote lab done. Failed:\n${failed.join('\n')}`
        : `🧪 Quote lab done — all ${names.length} probes relayed. Screenshot which strips painted.`);
    }

    if (!all[arg]) {
      return m.reply(`Unknown probe "${arg}".\n\n${names.join(', ')}`);
    }
    return sendProbe(sock, m.from, arg, all[arg]);
  },
};
