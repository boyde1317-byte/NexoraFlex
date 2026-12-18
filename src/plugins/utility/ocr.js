import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Extracts text from an image. Reply to or send a photo with `.ocr`.',
  replyHint: 'Send or reply to an image with `{prefix}ocr` to extract any text in it.',
  message: 'OCR — TEXT FROM IMAGE',
  failed: 'Could not download the image. Try again.',
  error: 'OCR service returned {status}',
  failed2: 'OCR processing failed.',
  empty: 'No readable text found in the image.',
  text: '🔍 *OCR RESULT*\n\n{displayText}',
  footer: '{botName} • OCR',
  label: '📋 Copy Text',
  failed3: 'OCR failed: {error}',
};

export default {
  name: 'ocr',
  aliases: ['readtext', 'textfromimage', 'extract'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 6000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    const isImage = m.type === 'imageMessage' || m.quoted?.type === 'imageMessage';
    if (!isImage) {
      return await m.reply.info(
        fill(TEXT.replyHint, { prefix: p }),
        TEXT.message
      );
    }

    await withReactionStatus(m, async () => {
      try {
        const target = m.type === 'imageMessage' ? m : m.quoted;
        const imgBuffer = await target.download().catch(() => null);

        if (!imgBuffer) throw new Error(TEXT.failed);

        const b64       = imgBuffer.toString('base64');
        const mimeType  = (target.msg ?? target.message?.imageMessage)?.mimetype ?? 'image/jpeg';

        const formData = new FormData();
        formData.append('base64Image', `data:${mimeType};base64,${b64}`);
        formData.append('language',    'eng');
        formData.append('isOverlayRequired', 'false');
        formData.append('OCREngine',   '2');

        const res = await fetch('https://api.ocr.space/parse/image', {
          method:  'POST',
          headers: { apikey: 'helloworld' },
          body:    formData,
          signal:  AbortSignal.timeout(20000),
        });

        if (!res.ok) throw new Error(fill(TEXT.error, { status: res.status }));
        const data = await res.json();

        if (data.IsErroredOnProcessing) {
          throw new Error(data.ErrorMessage?.[0] ?? TEXT.failed2);
        }

        const text = data.ParsedResults?.[0]?.ParsedText?.trim();
        if (!text) {
          return await m.reply.warn(TEXT.empty);
        }

        const displayText = text.slice(0, 1200);
        try {
          await copyResultCard(sock, m.from, {
            text:       fill(TEXT.text, { displayText }),
            footer:     fill(TEXT.footer, { botName: brand.name }),
            copyLabel:  TEXT.label,
            copyValue:  text,
          }, { quoted: m });
        } catch (_) {
          await m.reply(fill(TEXT.text, { displayText }), { contextInfo: buildEnrichedContextInfo() });
        }
      } catch (err) {
        await m.reply.error(fill(TEXT.failed3, { error: err.message }));
      }
    });
  }
};
