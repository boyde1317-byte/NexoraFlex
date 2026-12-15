/**
 * testai.js — .testai / .aiwire
 *
 * Standalone wire fixture. This intentionally does not import AIRich, the
 * Nexora rich-response builder, genaiRich, or any shared response helper.
 * It relays one captured Meta-style payload as directly as possible so the
 * result tests the WhatsApp payload itself.
 */

const MESSAGE_SECRET = 'W2InrzQiBEfFy1vvVADNYspuDLfyoXBBXPkYpdgECdI=';
const BOT_JID = '1807055946647697@bot';
const BOT_FBID = '867051314767696';
const RESPONSE_ID = 'cfae2fe7-7960-4d72-b130-f4c76a0ccb6b';
const ASSISTANT_MESSAGE_ID = 'assistant-msg-08db2738-88ff-4976-8384-8e087be58c0c';

const TEXT_1 = `Alright, let's open one up. I pulled this from your own baileys fork, so it's the real machinery, not a diagram from the internet.

*Step 1: what actually arrives on the wire*

When someone sends you "hello", your bot does not receive the word hello. It receives a blob of binary gibberish. WhatsApp compresses everything using a dictionary: common words are replaced by numbers. In your fork, that dictionary lives in \`lib/WABinary/constants.js\` — thousands of entries. The word \`message\` is just a token number. \`receipt\`, \`presence\`, \`enc\`, \`chatstate\` — all tokens. Even phone numbers get packed two digits per byte to save space.

Fun fact: that constants file is basically WhatsApp's full vocabulary. Browsing it shows you features that exist in the protocol before anyone documents them.

*Step 2: Baileys decodes the envelope*

A function called \`decodeBinaryNode\` (in \`lib/WABinary/decode.js\`) turns the gibberish into a tree. For that "hello" DM, it looks like this:`;

const CODE_1 = `{\n  tag: 'message',\n  attrs: {\n    from: '233XXXXXXXXX@s.whatsapp.net',\n    id: '3EB0A1B2C3D4',\n    t: '1765780000',\n    type: 'text',\n    notify: 'Their Name'\n  },\n  content: [\n    { tag: 'enc', attrs: { v: '2', type: 'msg' }, content: <encrypted bytes> }\n  ]\n}`;

const TEXT_2 = `Notice: *the word "hello" is nowhere in there.* The envelope only says who sent it, when, and what kind it is. The actual text is sealed inside that \`enc\` blob. Baileys decrypts it with the Signal session for that person's device, gets protobuf bytes, decodes those with WAProto, and only _then_ does your plugin see \`{ conversation: 'hello' }\`. Three layers, every single message.

In a group it's slightly different: \`attrs\` gains a \`participant\` (who in the group actually sent it — same field you used in your fake quote keys), and the \`enc\` type becomes \`skmsg\`, meaning group sender-key encryption instead of one-to-one.

*Step 3: stanzas you can read directly*

Not everything is encrypted. Typing indicators and read ticks travel as plain stanzas. When someone reads your message, this arrives:`;

const CODE_2 = `{\n  tag: 'receipt',\n  attrs: { from: '233XXXXXXXXX@s.whatsapp.net', id: '3EB0A1B2C3D4', type: 'read', t: '1765780060' }\n}`;

const TEXT_3 = `That's it. The \`id\` matches the message you sent, \`type: 'read'\` is the blue tick. Baileys turns this into the \`message-receipt.update\` event. Same with \`chatstate\` stanzas for "typing…" — pure envelope, no sealed letter inside, because there's nothing private to protect.

So the mental model: *stanzas are the postal system* — addresses, timestamps, delivery notices, all readable. *The \`enc\` blob is the sealed letter.* WhatsApp's servers are the post office: they see every envelope, never the letters.

Want to see your bot's real traffic? This standalone fixture is the direct wire test for that exact AIRich response shape.`;

const PROOF = {
  version: 1,
  useCase: 1,
  signature: 'HF2BN0OtO2fbpoEpQkljl4i7hLRDsaEg5P5Frb36v+W45g5Dia6YQhHFdenaYpdwGvJrtf1M+byFbkqOmJI+BA==',
  certificateChain: [
    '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',
  ],
};

const section = (primitive) => ({
  view_model: {
    __typename: 'GenAISingleLayoutViewModel',
    primitive,
  },
});

export default {
  name: 'testai',
  aliases: ['aiwire', 'testforwardedai'],
  category: 'owner',
  description: 'Standalone captured Meta-style AIRich wire fixture.',
  cooldown: 5000,
  permissions: { owner: true },

  execute: async ({ m, sock }) => {
    const sections = [
      section({ __typename: 'GenAIMarkdownTextUXPrimitive', text: TEXT_1 }),
      section({ __typename: 'GenAICodeUXPrimitive', language: '', code_blocks: [{ content: CODE_1, type: 'DEFAULT' }] }),
      section({ __typename: 'GenAIMarkdownTextUXPrimitive', text: TEXT_2 }),
      section({ __typename: 'GenAICodeUXPrimitive', language: '', code_blocks: [{ content: CODE_2, type: 'DEFAULT' }] }),
      section({ __typename: 'GenAIMarkdownTextUXPrimitive', text: TEXT_3 }),
    ];

    const unified = {
      response_id: RESPONSE_ID,
      sections,
      passthrough_payload: {
        __typename: 'XMSGGenAIJarvisPayload',
        envelope_schema_version: '1',
        jarvis_envelope: JSON.stringify({
          envelope_version: 1,
          stream_event_row: {
            display_text: [TEXT_1, TEXT_2, TEXT_3].join("\n\n"),
            display_text_ready: true,
            event_name: 'message.assistant',
            is_thread: true,
            message_id: ASSISTANT_MESSAGE_ID,
            occurred_at_ms: 1797322847805,
            parent_agent_id: '9a2e4a5a-1919-406e-a448-3a5616843553',
            payload: {},
            reply_to_message_id: '',
            role: 'assistant',
            seq: 10968,
            session_id: 'c201cd3c-2cda-4b81-980f-cbb51a6aac05',
            transcript_surface: 'main_chat',
            visibility: 'public',
          },
        }),
      },
    };

    const payload = {
      messageContextInfo: {
        messageSecret: MESSAGE_SECRET,
        botMetadata: {
          verificationMetadata: { proofs: [PROOF] },
          unifiedResponseMutation: {},
          botResponseId: RESPONSE_ID,
        },
        botGroupMetadata: {
          participantsMetadata: [{ botFbid: BOT_FBID }],
        },
        botRenderingConfigMetadata: {
          bloksVersioningId: 'b95615ba78ad09529ba5e8540450c3d35292592ccff1aaf72016b43cac22838b',
          pixelDensity: 1.75,
        },
      },
      botForwardedMessage: {
        message: {
          richResponseMessage: {
            messageType: 1,
            unifiedResponse: {
              data: Buffer.from(JSON.stringify(unified)).toString('base64'),
            },
            contextInfo: {
              forwardingScore: 1,
              isForwarded: true,
              forwardedAiBotMessageInfo: { botJid: BOT_JID },
              forwardOrigin: 5,
              botMessageSharingInfo: { forwardScore: 1 },
            },
          },
        },
      },
    };

    await sock.relayMessage(m.from, payload, {});
  },
};
