/**
 * proto.js — owner-only raw quoted-message resender.
 *
 * Rem exposes this as .proto / .resend. It relays the quoted WhatsApp
 * message payload without reconstructing it as ordinary text, then confirms
 * the operation through the same AIRich envelope used by the other tools.
 */
import {
  generateMessageIDV2,
  generateWAMessageFromContent,
  proto,
  inspectProto,
  decodeExperimentalMessage,
  encodeExperimentalMessage,
  encodeProtoFields,
  createExperimentalMessage,
} from 'baileys';
import { AIRich } from '../../lib/NIXCODE.js';

function quotedContent(m) {
  return m.quoted?.message
    || m.quoted?.msg
    || m.msg?.contextInfo?.quotedMessage
    || null;
}

function parseMutationValue(input) {
  const raw = String(input ?? '');
  if (!raw) throw new Error('a mutation value is required');
  try { return JSON.parse(raw); } catch { return raw; }
}

export function mutateProtoPath(content, path, value) {
  const message = proto.Message.fromObject(content);
  const clone = proto.Message.toObject(message, {
    defaults: false,
    bytes: Uint8Array,
    longs: String,
    enums: Number,
  });
  const segments = String(path || '').split('.').filter(Boolean);
  if (!segments.length) throw new Error('use a dotted protobuf path, for example interactiveMessage.body.text');
  let cursor = clone;
  for (let i = 0; i < segments.length - 1; i++) {
    const key = segments[i];
    if (cursor == null || !(key in cursor)) throw new Error(`path segment not found: ${key}`);
    cursor = cursor[key];
  }
  const leaf = segments.at(-1);
  if (cursor == null || !(leaf in cursor)) throw new Error(`field not found: ${path}`);
  cursor[leaf] = value;
  return proto.Message.fromObject(clone);
}

const EXPERIMENTAL_TESTS = {
  album: {
    messageType: 'albumMessage',
    value: { expectedImageCount: 2, expectedVideoCount: 0 },
    label: 'albumMessage count envelope',
  },
  stickerpack: {
    messageType: 'stickerPackMessage',
    value: {
      stickerPackId: 'nexora-experimental-pack',
      name: 'NEXORA Experimental',
      publisher: 'NEXORA MD',
      packDescription: 'Experimental protobuf test shape',
      stickers: [{ fileName: 'experimental-1.webp', emojis: ['🧪'], mimetype: 'image/webp' }],
      stickerPackSize: 1,
      stickerPackOrigin: 0,
    },
    label: 'stickerPackMessage metadata envelope',
  },
  lottie: {
    messageType: 'lottieStickerMessage',
    value: { message: { conversation: 'NEXORA experimental lottie wrapper' } },
    label: 'lottieStickerMessage wrapper',
  },
  groupstatus: {
    messageType: 'groupStatusMessageV2',
    value: { message: { conversation: 'NEXORA experimental group-status wrapper' } },
    label: 'groupStatusMessageV2 wrapper',
  },
  spoiler: {
    messageType: 'spoilerMessage',
    value: { message: { conversation: 'NEXORA experimental spoiler wrapper' } },
    label: 'spoilerMessage wrapper',
  },
  richcode: {
    messageType: 'botForwardedMessage',
    value: {
      message: {
        richResponseMessage: {
          messageType: 1,
          submessages: [{
            messageType: 5,
            codeMetadata: {
              codeLanguage: 'javascript',
              codeBlocks: [{ highlightType: 0, codeContent: 'https://example.com/nexora-test' }],
            },
          }],
          contextInfo: {
            botMessageSharingInfo: { forwardScore: 2 },
          },
        },
      },
    },
    label: 'botForwardedMessage richResponseMessage code card',
  },
  unifiedresponse: {
    messageType: 'botForwardedMessage',
    value: {
      message: {
        richResponseMessage: {
          messageType: 1,
          submessages: [{
            messageType: 5,
            codeMetadata: {
              codeLanguage: 'text',
              codeBlocks: [{ highlightType: 0, codeContent: 'NEXORA unified response probe' }],
            },
          }],
          unifiedResponse: {
            data: Buffer.from(JSON.stringify({
              response_id: 'nexora-experimental',
              sections: [{
                view_model: {
                  __typename: 'GenAIAddonActionLayoutViewModel',
                  addon_action_type: 'COPY_TO_CLIPBOARD',
                  primitives: [{ __typename: 'GenAIMarkdownTextUXPrimitive', text: 'NEXORA unified response' }],
                },
              }],
            })).toString('base64'),
          },
          contextInfo: {
            botMessageSharingInfo: { forwardScore: 2 },
          },
        },
      },
    },
    label: 'botForwardedMessage unifiedResponse JSON',
  },
  limitsharing: {
    messageType: 'messageContextInfo',
    value: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      botMetadata: { messageDisclaimerText: 'NEXORA experimental bot metadata' },
      limitSharingV2: {
        sharingLimited: false,
        trigger: 1,
        limitSharingSettingTimestamp: Date.now(),
        initiatedByMe: false,
      },
    },
    label: 'messageContextInfo botMetadata and limitSharingV2',
  },
  musicannotation: {
    messageType: 'videoMessage',
    value: {
      annotations: [{
        embeddedContent: {
          embeddedMusic: {
            musicContentMediaId: 'nexora-experimental',
            songId: 'nexora-song',
            author: 'NEXORA MD',
            title: 'Experimental annotation',
            artistAttribution: 'https://github.com/rexxzyid/Elaina-Multidevice',
          },
        },
        embeddedAction: true,
      }],
    },
    label: 'videoMessage annotations embeddedMusic',
  },
};

function experimentalHelp(prefix = '.') {
  return [
    '*NEXORA EXPERIMENTAL PROTO LAB*',
    '',
    `${prefix}proto test list`,
    `${prefix}proto test <album|stickerpack|lottie|groupstatus|spoiler>`,
    `${prefix}proto test <richcode|unifiedresponse|limitsharing|musicannotation>`,
    `${prefix}proto test wire`,
    '',
    'These owner-only commands send fork-supported experimental envelopes or inspect unknown-field preservation.',
  ].join('\n');
}

async function runExperimentalTest({ sock, m, name }) {
  if (name === 'wire') {
    const baseline = createExperimentalMessage('albumMessage', EXPERIMENTAL_TESTS.album.value);
    const unknown = encodeProtoFields([{ fieldNumber: 1999, wireType: 2, value: 'nexora-experimental' }]);
    const input = new Uint8Array(baseline.encoded.length + unknown.length);
    input.set(baseline.encoded);
    input.set(unknown, baseline.encoded.length);
    const envelope = decodeExperimentalMessage(proto.Message, input);
    const roundTrip = encodeExperimentalMessage(envelope);
    const preserved = roundTrip.slice(-unknown.length).every((byte, index) => byte === unknown[index]);
    return m.reply([
      '*NEXORA EXPERIMENTAL WIRE TEST*',
      `input bytes: ${input.length}`,
      `unknown fields detected: ${envelope.unknownFields.length}`,
      `unknown field numbers: ${envelope.fieldNumbers().join(', ') || 'none'}`,
      `unknown bytes preserved: ${preserved ? 'yes' : 'no'}`,
      `round-trip bytes: ${roundTrip.length}`,
    ].join('\n'));
  }

  const test = EXPERIMENTAL_TESTS[name];
  if (!test) return m.reply(experimentalHelp());

  await m.reply([
    '*NEXORA EXPERIMENTAL PROTO PROBE*',
    `test: ${name}`,
    `shape: ${test.label}`,
    'Sending the experimental envelope now. A client may show a placeholder or no bubble when it does not support the shape.',
  ].join('\n'));

  try {
    const built = createExperimentalMessage(test.messageType, test.value);
    const generated = generateWAMessageFromContent(m.from, built.message, {
      messageId: generateMessageIDV2(),
      userJid: sock.user?.id,
    });
    const fields = inspectProto(built.encoded);
    const envelope = decodeExperimentalMessage(proto.Message, built.encoded);
    await sock.relayMessage(m.from, generated.message, { messageId: generated.key.id });
    return m.reply([
      '*NEXORA EXPERIMENTAL PROTO SENT*',
      `test: ${name}`,
      `shape: ${test.label}`,
      `encoded bytes: ${built.encoded.length}`,
      `wire fields: ${fields.length}`,
      `unknown fields: ${envelope.unknownFields.length}`,
    ].join('\n'));
  } catch (error) {
    return m.reply([
      '*NEXORA EXPERIMENTAL PROTO FAILED*',
      `test: ${name}`,
      `error: ${error.message || error}`,
    ].join('\n'));
  }
}

export default {
  name: 'proto',
  aliases: ['resend', 'dump'],
  category: 'owner',
  description: 'Inspect, mutate, resend, or test experimental proto payloads. Usage: .proto [inspect|mutate|test|resend]',
  permissions: { owner: true },
  cooldown: 2500,
  execute: async ({ sock, m, args }) => {
    const content = quotedContent(m);
    if (!content || typeof content !== 'object' || !Object.keys(content).length) {
      if (String(args?.[0] || '').toLowerCase() === 'test') {
        return runExperimentalTest({ sock, m, name: String(args?.[1] || '').toLowerCase() });
      }
      return m.reply('Reply to a message first, then send .proto inspect or .proto resend.');
    }

    const type = Object.keys(content)[0] || 'unknown';

    if (String(args?.[0] || '').toLowerCase() === 'test') {
      return runExperimentalTest({ sock, m, name: String(args?.[1] || '').toLowerCase() });
    }

    // Controlled mutation mode: clone only generated WAProto fields, change a
    // single dotted path, and relay the mutated message. We never fall back to
    // relaying the original payload if mutation or relay fails.
    if (String(args?.[0] || '').toLowerCase() === 'mutate') {
      try {
        const path = args?.[1];
        const value = parseMutationValue(args?.slice(2).join(' '));
        const mutated = mutateProtoPath(content, path, value);
        const encoded = proto.Message.encode(mutated).finish();
        const fields = inspectProto(encoded);
        const envelope = decodeExperimentalMessage(proto.Message, encoded);
        const generated = generateWAMessageFromContent(m.from, mutated, {
          messageId: generateMessageIDV2(),
          userJid: sock.user?.id,
        });
        await sock.relayMessage(m.from, generated.message, { messageId: generated.key.id });
        return m.reply([
          '*NEXORA PROTO MUTATION SENT*',
          `type: ${type}`,
          `path: ${path}`,
          `value: ${JSON.stringify(value)}`,
          `encoded bytes: ${encoded.length}`,
          `wire fields: ${fields.length}`,
          `unknown fields: ${envelope.unknownFields.length}`,
        ].join('\n'));
      } catch (error) {
        return m.reply(`Proto mutation failed: ${error.message || error}`);
      }
    }

    // Discovery mode: show the wire fields represented by this fork's current
    // generated schema without relaying anything. This is the practical bridge
    // between a captured WhatsApp shape and a future WAProto addition.
    if (['inspect', 'fields', 'analyse', 'analyze'].includes(String(args?.[0] || '').toLowerCase())) {
      try {
        const message = proto.Message.fromObject(content);
        const encoded = proto.Message.encode(message).finish();
        const fields = inspectProto(encoded);
        const envelope = decodeExperimentalMessage(proto.Message, encoded);
        const lines = fields.map((field, index) => {
          const value = field.wireType === 2
            ? `bytes=${field.value.length}`
            : `value=${String(field.value)}`;
          return `${index + 1}. field ${field.fieldNumber} · wire ${field.wireType} · ${value}`;
        });
        return m.reply([
          '*NEXORA PROTO INSPECTOR*',
          `top-level type: ${type}`,
          `encoded bytes: ${encoded.length}`,
          `unknown fields: ${envelope.unknownFields.length}`,
          '',
          lines.length ? lines.join('\n') : 'No encoded fields found.',
          '',
          'Use `.proto resend` to relay the quoted payload unchanged.',
        ].join('\n'));
      } catch (error) {
        return m.reply(`Proto inspection failed: ${error.message || error}`);
      }
    }

    try {
      let relayed = false;
      if (typeof generateWAMessageFromContent === 'function') {
        const generated = generateWAMessageFromContent(m.from, content, {
          messageId: generateMessageIDV2(),
          userJid: sock.user?.id,
        });
        await sock.relayMessage(m.from, generated.message, { messageId: generated.key.id });
        relayed = true;
      } else {
        await sock.relayMessage(m.from, content, { messageId: generateMessageIDV2() });
        relayed = true;
      }

      if (!relayed) throw new Error('The raw relay did not produce a message.');
      try {
        await new AIRich(sock)
          .setTitle('NEXORA PROTO RESENDER')
          .addText(`## Raw message resent\n\nPayload type: **${type}**\n\nThe quoted message was relayed without converting it to plain text.`)
          .setFooter('Owner tool • raw payload relay')
          .send(m.from, { quoted: m });
      } catch (richError) {
        console.warn('[proto] confirmation card failed:', richError.message);
        await m.reply(`Raw message resent successfully.\nPayload type: ${type}`);
      }
    } catch (error) {
      console.error('[proto] relay failed:', error);
      try {
        await sock.relayMessage(m.from, content, { messageId: generateMessageIDV2() });
        return m.reply(`Raw fallback relay succeeded.\nPayload type: ${type}`);
      } catch (fallbackError) {
        return m.reply(`Raw relay failed: ${fallbackError.message || error.message}`);
      }
    }
  },
};
