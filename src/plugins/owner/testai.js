/**
 * testai.js — .testai / .aiwire
 *
 * Owner-only wire test for the Meta-style botForwardedMessage envelope used
 * by WhatsApp's AIRich renderer. The structure follows a captured response:
 * bot metadata, rendering metadata, participant metadata, proof chain,
 * forwarded richResponseMessage, code primitive, and Jarvis passthrough data.
 */
import crypto from 'node:crypto';

const BOT_JID = '1807055946647697@bot';
const BOT_FBID = '867051314767696';
const BLOKS_VERSIONING_ID = 'b95615ba78ad09529ba5e8540450c3d35292592ccff1aaf72016b43cac22838b';

// Captured WhatsApp bot proof used by the reference payload.
const PROOF = {
  version: 1,
  useCase: 1,
  signature: 'HF2BN0OtO2fbpoEpQkljl4i7hLRDsaEg5P5Frb36v+W45g5Dia6YQhHFdenaYpdwGvJrtf1M+byFbkqOmJI+BA==',
  certificateChain: [
    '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',
  ],
};

const layout = (primitive) => ({
  view_model: {
    __typename: 'GenAISingleLayoutViewModel',
    primitive,
  },
});

export default {
  name: 'testai',
  aliases: ['aiwire', 'testforwardedai'],
  category: 'owner',
  description: 'Owner-only test of the captured Meta-style forwarded AIRich envelope.',
  cooldown: 5000,
  permissions: { owner: true },

  execute: async ({ m, sock }) => {
    const responseId = crypto.randomUUID();
    const botResponseId = crypto.randomUUID();
    const messageId = `assistant-msg-${crypto.randomUUID()}`;
    const secret = crypto.randomBytes(32);
    const now = Date.now();
    const markdown = 'NEXORA forwarded AIRich wire test\n\nThis card arrived through the captured botForwardedMessage envelope.';
    const code = "{ tag: 'message', attrs: { type: 'text' }, content: [{ tag: 'enc', attrs: { v: '2', type: 'msg' } }] }";

    const sections = [
      layout({ __typename: 'GenAIMarkdownTextUXPrimitive', text: markdown }),
      layout({
        __typename: 'GenAICodeUXPrimitive',
        language: 'javascript',
        code_blocks: [{ content: code, type: 'DEFAULT' }],
      }),
      layout({
        __typename: 'GenAIMarkdownTextUXPrimitive',
        text: 'Wire fields: messageSecret, botMetadata, botRenderingConfigMetadata, botForwardedMessage.',
      }),
    ];

    const jarvisEnvelope = {
      envelope_version: 1,
      stream_event_row: {
        display_text: markdown,
        display_text_ready: true,
        event_name: 'message.assistant',
        message_id: messageId,
        occurred_at_ms: now,
        is_thread: true,
        payload: {},
        role: 'assistant',
        seq: 1,
        transcript_surface: 'main_chat',
        visibility: 'public',
      },
      reply_to_message_id: '',
      session_id: responseId,
    };

    const richResponse = {
      messageType: 1,
      unifiedResponse: {
        data: Buffer.from(JSON.stringify({
          response_id: responseId,
          sections,
          passthrough_payload: {
            __typename: 'XMSGGenAIJarvisPayload',
            envelope_schema_version: '1',
            jarvis_envelope: JSON.stringify(jarvisEnvelope),
          },
        })).toString('base64'),
      },
      contextInfo: {
        forwardingScore: 1,
        isForwarded: true,
        forwardedAiBotMessageInfo: { botJid: BOT_JID },
        forwardOrigin: 5,
        botMessageSharingInfo: { forwardScore: 1 },
      },
    };

    await sock.relayMessage(
      m.from,
      {
        messageContextInfo: {
          messageSecret: secret,
          botMetadata: {
            botResponseId,
            verificationMetadata: { proofs: [PROOF] },
            unifiedResponseMutation: {},
          },
          botGroupMetadata: {
            participantsMetadata: [{ botFbid: BOT_FBID }],
          },
          botRenderingConfigMetadata: {
            bloksVersioningId: BLOKS_VERSIONING_ID,
            pixelDensity: 1.75,
          },
        },
        botForwardedMessage: {
          message: { richResponseMessage: richResponse },
        },
      },
      { messageId: crypto.randomUUID().replaceAll('-', '').slice(0, 32).toUpperCase() },
    );
  },
};
