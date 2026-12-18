/**
 * .metarich — standalone Meta AI rich-response render test.
 *
 * This command is deliberately separate from the normal AI reply path. It
 * sends one captured-shape envelope to the current chat so rendering can be
 * tested without changing existing AI behavior.
 */
import { randomBytes, randomUUID } from 'node:crypto';

const BOT_JID = '867051314767696@bot';
const BOT_FBID = '867051314767696';
const BLOKS_VERSIONING_ID =
  'b95615ba78ad09529ba5e8540450c3d35292592ccff1aaf72016b43cac22838b';

function buildStandalonePayload(jid) {
  const responseId = randomUUID();
  const quotedSecret = randomBytes(32);
  const unified = {
    response_id: responseId,
    sections: [{
      view_model: {
        __typename: 'GenAISingleLayoutViewModel',
        primitive: {
          __typename: 'GenAIMarkdownTextUXPrimitive',
          text: 'NEXORA standalone Meta AI rich-response render test',
        },
      },
    }],
  };

  const isGroup = String(jid).endsWith('@g.us');
  return {
    ...(isGroup ? {
      senderKeyDistributionMessage: {
        groupId: jid,
        axolotlSenderKeyDistributionMessage: '',
      },
    } : {}),
    messageContextInfo: {
      messageSecret: randomBytes(32),
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      botMetadata: {
        messageDisclaimerText: '',
        botResponseId: responseId,
        verificationMetadata: { proofs: [] },
      },
      ...(isGroup ? {
        botGroupMetadata: {
          participantsMetadata: [{ botFbid: BOT_FBID }],
        },
      } : {}),
      botRenderingConfigMetadata: {
        bloksVersioningId: BLOKS_VERSIONING_ID,
        pixelDensity: 1.75,
      },
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          unifiedResponse: {
            // Meta's captured protobuf carries raw UTF-8 JSON bytes here.
            data: Buffer.from(JSON.stringify(unified), 'utf8'),
          },
          contextInfo: {
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: { botJid: BOT_JID },
            forwardOrigin: 4,
            quotedType: 0,
            quotedMessage: {
              conversation: 'Standalone Meta AI render test',
              messageContextInfo: { messageSecret: quotedSecret },
            },
          },
        },
      },
    },
  };
}

export default {
  name: 'metarich',
  aliases: ['metatest', 'richwire'],
  category: 'owner',
  description: 'Send the isolated Meta AI rich-response render test.',
  permissions: { owner: true },
  cooldown: 5000,

  execute: async ({ sock, m }) => {
    const jid = String(m.from);
    const messageId = randomUUID().replaceAll('-', '').slice(0, 20).toUpperCase();
    const payload = buildStandalonePayload(jid);

    await sock.relayMessage(jid, payload, { messageId });
    await m.reply(`✅ Standalone Meta AI test sent.\n\nChat type: ${jid.endsWith('@g.us') ? 'group' : 'private'}\nProduction AI sender: unchanged`);
  },
};
