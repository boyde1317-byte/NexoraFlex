/**
 * Owner-only compatibility probes for legacy quoted-message shapes.
 *
 * These are deliberately synthetic: they test serializer/client tolerance for
 * message shapes without replaying captured WhatsApp media keys, identities,
 * newsletter metadata, invite links, or third-party content.
 *
 * Commands:
 *   .testdocument     direct documentMessage with full contextInfo shape
 *   .testgif          real local MP4 sent as videoMessage + gifPlayback
 *   .testaudio       real local OGG sent as audioMessage / PTT
 *   .testcontact     contactMessage quote
 *   .testgroupinvite groupInviteMessage quote
 *   .testquotes all  run every probe in sequence
 */

const TEST_LABEL = 'NEXORA COMPATIBILITY TEST';
const TEST_PARTICIPANT = '0@s.whatsapp.net';
const TEST_GROUP = '0000000000-0000000000@g.us';
const TEST_NEWSLETTER = '120363000000000000@newsletter';
const TEST_DOCUMENT = new URL('../../../media/tests/nexora-compatibility.png', import.meta.url);
const TEST_VIDEO = new URL('../../../media/tests/nexora-compatibility.mp4', import.meta.url);
const TEST_AUDIO = new URL('../../../media/tests/nexora-compatibility.ogg', import.meta.url);
const TEST_TYPES = Object.freeze({
  testdocument: 'document',
  testgif: 'gif',
  testaudio: 'audio',
  testcontact: 'contact',
  testgroupinvite: 'groupInvite',
});

const TEST_NAMES = Object.freeze(Object.keys(TEST_TYPES));

function testText(type) {
  return `${TEST_LABEL}\n\nShape: ${type}\nThis synthetic quote contains no real media or external identity.`;
}

export function buildDirectDocumentEnvelope(jid) {
  return {
    documentMessage: {
      // These fields preserve the captured document wire shape. Empty media
      // values are intentional: stale encrypted WhatsApp media cannot be
      // replayed safely and would only produce a broken download.
      url: '',
      mimetype: 'image/png',
      fileSha256: Buffer.alloc(0),
      fileLength: 0,
      mediaKey: Buffer.alloc(0),
      fileName: 'NEXORA compatibility test',
      fileEncSha256: Buffer.alloc(0),
      directPath: '',
      mediaKeyTimestamp: Math.floor(Date.now() / 1000),
      jpegThumbnail: Buffer.alloc(0),
      contextInfo: {
        participant: TEST_PARTICIPANT,
        quotedMessage: {
          contactMessage: {
            displayName: 'NEXORA Test Contact',
            vcard: 'BEGIN:VCARD\nVERSION:3.0\nN:;NEXORA Test;;;\nFN:NEXORA Test Contact\nEND:VCARD',
          },
        },
        remoteJid: jid,
        mentionedJid: [TEST_PARTICIPANT],
        forwardingScore: 1,
        isForwarded: true,
        forwardedNewsletterMessageInfo: {
          newsletterJid: TEST_NEWSLETTER,
          newsletterName: 'NEXORA Compatibility Test Channel',
        },
      },
      caption: 'NEXORA direct document shape test',
    },
  };
}

export function buildQuotedShape(type) {
  switch (type) {
    case 'document':
      return {
        documentMessage: {
          mimetype: 'text/plain',
          fileName: 'nexora-compatibility-test.txt',
          fileLength: 0,
          caption: 'NEXORA document shape test',
        },
      };
    case 'gif':
      return {
        videoMessage: {
          mimetype: 'video/mp4',
          fileLength: 0,
          seconds: 1,
          gifPlayback: true,
          caption: 'NEXORA GIF/video shape test',
          title: 'NEXORA test video',
        },
      };
    case 'audio':
      return {
        audioMessage: {
          mimetype: 'audio/ogg; codecs=opus',
          fileLength: 0,
          seconds: 1,
          ptt: true,
        },
      };
    case 'contact':
      return {
        contactMessage: {
          displayName: 'NEXORA Test Contact',
          vcard: 'BEGIN:VCARD\nVERSION:3.0\nN:;NEXORA Test;;;\nFN:NEXORA Test Contact\nEND:VCARD',
        },
      };
    case 'groupInvite':
      return {
        groupInviteMessage: {
          groupJid: TEST_GROUP,
          inviteCode: 'NEXORA-TEST',
          groupName: 'NEXORA Compatibility Test Group',
          caption: 'Synthetic group invite shape test',
        },
      };
    default:
      throw new TypeError(`Unknown quote shape: ${type}`);
  }
}

export function buildCompatibilityEnvelope(jid, type, quotedMessage) {
  return {
    extendedTextMessage: {
      text: testText(type),
      contextInfo: {
        participant: TEST_PARTICIPANT,
        remoteJid: jid,
        stanzaId: `NEXORA-TEST-${type}-${Date.now()}`,
        quotedMessage,
      },
    },
  };
}

async function relayShape(sock, m, type) {
  if (type === 'document') {
    const { readFile } = await import('node:fs/promises');
    const envelope = buildDirectDocumentEnvelope(m.from).documentMessage;
    return sock.sendMessage(m.from, {
      document: await readFile(TEST_DOCUMENT),
      mimetype: envelope.mimetype,
      fileName: envelope.fileName,
      caption: envelope.caption,
      contextInfo: envelope.contextInfo,
    }, {});
  }
  if (type === 'gif') {
    const { readFile } = await import('node:fs/promises');
    return sock.sendMessage(m.from, {
      video: await readFile(TEST_VIDEO),
      mimetype: 'video/mp4',
      gifPlayback: true,
      caption: 'NEXORA GIF/video compatibility test',
      title: 'NEXORA test video',
    }, { quoted: m });
  }
  if (type === 'audio') {
    const { readFile } = await import('node:fs/promises');
    return sock.sendMessage(m.from, {
      audio: await readFile(TEST_AUDIO),
      mimetype: 'audio/ogg; codecs=opus',
      ptt: true,
    }, { quoted: m });
  }
  const message = buildCompatibilityEnvelope(m.from, type, buildQuotedShape(type));
  return sock.relayMessage(m.from, message, {});
}

async function runAll(sock, m) {
  const results = [];
  for (const command of TEST_NAMES) {
    const type = TEST_TYPES[command];
    try {
      await relayShape(sock, m, type);
      results.push(`✅ ${command}`);
    } catch (error) {
      results.push(`❌ ${command}: ${String(error?.message || error).slice(0, 120)}`);
    }
  }
  return results.join('\n');
}

export default {
  name: 'testdocument',
  aliases: ['testgif', 'testaudio', 'testcontact', 'testgroupinvite', 'testquotes'],
  category: 'owner',
  description: 'Owner-only compatibility probes for synthetic quoted-message shapes.',
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ sock, m, commandName, args }) => {
    const command = commandName || 'testdocument';
    if (command === 'testquotes' && args[0]?.toLowerCase() === 'all') {
      await m.reply(`🧪 Running ${TEST_NAMES.length} NEXORA compatibility probes...`);
      return m.reply(await runAll(sock, m));
    }

    const type = TEST_TYPES[command];
    if (!type) {
      return m.reply(`Usage: .testdocument | .testgif | .testaudio | .testcontact | .testgroupinvite | .testquotes all`);
    }

    try {
      await relayShape(sock, m, type);
      if (command === 'testdocument') {
        return typeof m.react === 'function' ? m.react('✅') : undefined;
      }
      return m.reply(`✅ Sent ${type} compatibility probe.\n_This is synthetic NEXORA test data._`);
    } catch (error) {
      console.error(`[${command}]`, error);
      return m.reply(`❌ ${type} compatibility probe failed: ${String(error?.message || error).slice(0, 160)}`);
    }
  },
};
