import { withReactionStatus } from '../../lib/cosmetics.js';
import { copyResultCard } from '../../lib/interactiveKit.js';
import { fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Uploads text to paste.rs and returns a shareable link. Reply to a text message or type directly.',
  usage: 'Usage:\n• `{prefix}paste <your text>` — paste typed text\n• Reply to any message with `{prefix}paste` — paste that message\n\nReturns a shareable link.',
  message: 'PASTE ONLINE',
  tooBig: 'Text too long. Maximum {max} characters.',
  error: 'Paste service returned {status}.',
  error2: 'Unexpected response from paste service.',
  message2: '📋 *PASTED ONLINE*\n\n🔗 Link: {url}\n📝 Preview: {preview}{text}\n📏 Length: {length} characters',
  footer: '{botName} • Paste',
  label: '📋 Copy Link',
  failed: 'Failed to paste: {error}',
};

export default {
  name: 'paste',
  aliases: ['hastebin', 'upload'], // 'pastebin' reserved for the pastebin.com plugin
  category: 'utility',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    let text = '';

    if (m.quoted && m.quoted.body) {
      text = m.quoted.body.trim();
    } else {
      text = args.join(' ').trim();
    }

    if (!text) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.message
      );
    }

    if (text.length > 50000) {
      return await m.reply.error(fill(TEXT.tooBig, { max: 50000 }));
    }

    await withReactionStatus(m, async () => {
      try {
        const res = await fetch('https://paste.rs/', {
          method:  'POST',
          headers: { 'Content-Type': 'text/plain' },
          body:    text,
          signal:  AbortSignal.timeout(10000),
        });

        if (!res.ok) throw new Error(fill(TEXT.error, { status: res.status }));
        const url = (await res.text()).trim();
        if (!url.startsWith('http')) throw new Error(TEXT.error2);

        const preview = text.slice(0, 80).replace(/\n/g, ' ');
        const bodyText = fill(TEXT.message2, { url, preview, text: text.length > 80 ? '...' : '', length: text.length });

        try {
          await copyResultCard(sock, m.from, {
            text:       bodyText,
            footer:     fill(TEXT.footer, { botName: brand.name }),
            copyLabel:  TEXT.label,
            copyValue:  url,
          }, { quoted: m });
        } catch (_) {
          await m.reply(bodyText);
        }
      } catch (err) {
        await m.reply.error(fill(TEXT.failed, { error: err.message }));
      }
    });
  }
};
