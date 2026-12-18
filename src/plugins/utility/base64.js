import { copyResultCard, mixedCard, selectMenu } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Encodes or decodes base64. .base64 encode <text> | .base64 decode <b64>',
  text: '🔐 *BASE64 UTILITY*\n\nChoose an operation:',
  footer: 'Supports plain text and any UTF-8 input',
  title: '⚡ Choose Operation',
  title2: 'Encoding',
  title3: '📤 Encode to Base64',
  rowDescription: 'Convert plain text → base64 string',
  title4: 'Decoding',
  title5: '📥 Decode from Base64',
  rowDescription2: 'Convert base64 string → plain text',
  usage: 'Usage:\n• `{prefix}base64 encode <text>` — convert text to base64\n• `{prefix}base64 decode <base64>` — decode base64 to text',
  message: 'BASE64',
  error: 'Please provide text to encode/decode.',
  tooBig: 'Input too long (max {max} characters).',
  error2: 'Decoded result contains non-printable characters — input may not be valid base64 text.',
  message2: '🔐 *BASE64 {value}*\n\n📥 *Input:*\n{value2}\n\n📤 *Result:*\n`{preview}`',
  message3: '📥 Decode It Back',
  message4: '📤 Encode Again',
  footer2: 'BASE64 {value} • {length} chars',
  label: '📋 Copy {value}',
  text2: '🔐 New Encode',
  title6: 'BASE64 {value}',
  title7: '📥 Input  : {value}',
  title8: '📤 Result:',
  decodedText: 'Decoded Text',
  invalidBaseInput: 'Invalid base64 input: ',
};

export default {
  name: 'base64',
  aliases: ['b64', 'encode', 'decode'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 1500,
  execute: async ({ m, sock, args, body, prefix }) => {
    const p = prefix || '.';
    const [mode, ...rest] = args;
    const input = rest.join(' ').trim();

    const rawCmd = body.slice(p.length).trim().split(/\s+/)[0].toLowerCase();
    let op = mode?.toLowerCase();
    if (rawCmd === 'encode') op = 'encode';
    if (rawCmd === 'decode') op = 'decode';

    if (!op || !['encode', 'decode'].includes(op)) {
      try {
        return await selectMenu(sock, m.from, {
          text:   TEXT.text,
          footer: TEXT.footer,
        }, TEXT.title, [
          { title: TEXT.title2, rows: [
            { id: `${p}base64 encode `, title: TEXT.title3, description: TEXT.rowDescription },
          ]},
          { title: TEXT.title4, rows: [
            { id: `${p}base64 decode `, title: TEXT.title5, description: TEXT.rowDescription2 },
          ]},
        ], [], { quoted: m });
      } catch (_) {}
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.message
      );
    }

    const subject = op === mode?.toLowerCase() ? input : args.join(' ').trim();
    if (!subject) {
      return await m.reply.error(TEXT.error);
    }
    if (subject.length > 2000) {
      return await m.reply.error(fill(TEXT.tooBig, { max: 2000 }));
    }

    try {
      let result;
      if (op === 'encode') {
        result = Buffer.from(subject, 'utf-8').toString('base64');
      } else {
        const buf = Buffer.from(subject, 'base64');
        result = buf.toString('utf-8');
        if (!/[\x20-\x7E\n\r\t]/.test(result)) {
          throw new Error(TEXT.error2);
        }
      }

      const preview   = result.length > 200 ? result.slice(0, 197) + '…' : result;
      const bodyText  = fill(TEXT.message2, { value: op.toUpperCase(), value2: subject.length > 80 ? subject.slice(0, 77) + '…' : subject, preview });
      const flipOp    = op === 'encode' ? 'decode' : 'encode';
      const flipLabel = op === 'encode' ? TEXT.message3 : TEXT.message4;

      try {
        return await copyResultCard(sock, m.from, {
          text:       bodyText,
          footer:     fill(TEXT.footer2, { value: op.toUpperCase(), length: result.length }),
          copyLabel:  fill(TEXT.label, { value: op === 'encode' ? 'Base64' : TEXT.decodedText }),
          copyValue:  result,
          extraButtons: [
            { text: flipLabel,        id: `${p}base64 ${flipOp} ${result.slice(0, 200)}` },
            { text: TEXT.text2,  id: `${p}encode` },
          ],
        }, { quoted: m });
      } catch (err) {
        console.warn('[base64] Tier 1 (copyResultCard) failed:', err.message);
      }

      const { asciiBuilder } = await import('../../ui/asciiBuilder.js');
      await m.reply(asciiBuilder.box(fill(TEXT.title6, { value: op.toUpperCase() }), [
        fill(TEXT.title7, { value: subject.length > 60 ? subject.slice(0, 57) + '...' : subject }),
        ``,
        TEXT.title8,
        result.length > 800 ? result.slice(0, 797) + '...' : result,
      ]));
    } catch (err) {
      await m.reply.error(`${op === 'decode' ? TEXT.invalidBaseInput : ''}${err.message}`);
    }
  },
};
