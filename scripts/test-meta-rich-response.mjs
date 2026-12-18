#!/usr/bin/env node
/**
 * Standalone Meta AI rich-response envelope test.
 *
 * This intentionally does not import or modify NEXORA's production sender or
 * relay bridge. It validates the captured Meta protobuf shape in isolation so
 * the envelope can be tested before any production integration is enabled.
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';

const BOT_JID = '867051314767696@bot';
const BOT_FBID = '867051314767696';
const BLOKS_VERSIONING_ID =
  'b95615ba78ad09529ba5e8540450c3d35292592ccff1aaf72016b43cac22838b';

function buildTestEnvelope({ jid, quotedText = 'test quote' }) {
  const responseId = randomUUID();
  const unified = {
    response_id: responseId,
    sections: [
      {
        view_model: {
          primitive: {
            __typename: 'GenAIMarkdownTextUXPrimitive',
            text: 'Standalone Meta AI rich-response test',
          },
          __typename: 'GenAISingleLayoutViewModel',
        },
      },
    ],
  };
  const unifiedData = Buffer.from(JSON.stringify(unified), 'utf8');
  const isGroup = jid.endsWith('@g.us');
  const quoteSecret = randomBytes(32);

  return {
    messageContextInfo: {
      messageSecret: randomBytes(32),
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      botMetadata: {
        messageDisclaimerText: '',
        botResponseId: responseId,
        verificationMetadata: { proofs: [] },
      },
      ...(isGroup
        ? { botGroupMetadata: { participantsMetadata: [{ botFbid: BOT_FBID }] } }
        : {}),
      botRenderingConfigMetadata: {
        bloksVersioningId: BLOKS_VERSIONING_ID,
        pixelDensity: 1.75,
      },
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          unifiedResponse: { data: unifiedData },
          contextInfo: {
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: { botJid: BOT_JID },
            forwardOrigin: 4,
            quotedType: 0,
            conversation: quotedText,
            quotedMessage: { conversation: quotedText, messageContextInfo: { messageSecret: quoteSecret } },
          },
        },
      },
    },
  };
}

async function mockRelay(jid, payload) {
  assert.equal(typeof jid, 'string');
  assert.ok(payload.botForwardedMessage);
  return { jid, payload };
}

function assertEnvelope(payload, jid) {
  const context = payload.messageContextInfo;
  const rich = payload.botForwardedMessage.message.richResponseMessage;
  assert.ok(Buffer.isBuffer(context.messageSecret), 'outer messageSecret must be bytes');
  assert.equal(context.messageSecret.length, 32);
  assert.equal(context.botRenderingConfigMetadata.bloksVersioningId, BLOKS_VERSIONING_ID);
  assert.equal(context.botRenderingConfigMetadata.pixelDensity, 1.75);
  assert.ok(Buffer.isBuffer(rich.unifiedResponse.data), 'unifiedResponse.data must be raw bytes');
  assert.deepEqual(JSON.parse(rich.unifiedResponse.data.toString('utf8')).sections.length, 1);
  assert.ok(Buffer.isBuffer(rich.contextInfo.quotedMessage.messageContextInfo.messageSecret));

  const hasGroupMetadata = Boolean(context.botGroupMetadata);
  assert.equal(hasGroupMetadata, jid.endsWith('@g.us'), 'group metadata must be group-only');
  if (hasGroupMetadata) {
    assert.equal(context.botGroupMetadata.participantsMetadata[0].botFbid, BOT_FBID);
  }
}

const privateJid = '15551234567@s.whatsapp.net';
const groupJid = '120363000000000000@g.us';
const privateResult = await mockRelay(privateJid, buildTestEnvelope({ jid: privateJid }));
const groupResult = await mockRelay(groupJid, buildTestEnvelope({ jid: groupJid }));
assertEnvelope(privateResult.payload, privateJid);
assertEnvelope(groupResult.payload, groupJid);

console.log('PASS standalone Meta AI rich-response envelope suite');
console.log('- private chat: outer secret, rendering metadata, raw unified bytes, no botGroupMetadata');
console.log('- group chat: outer secret, rendering metadata, raw unified bytes, botGroupMetadata present');
console.log(`- bot JID: ${BOT_JID}`);
