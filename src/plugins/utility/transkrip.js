import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: '📝 Transcribe a voice note, audio or video to text. Reply with .transcript',
  replyHint: 'Transcribes voice notes, audio and video into text (Groq Whisper, fast).\n\nReply to a voice note with `{prefix}transkrip`, or add a language hint: `{prefix}transkrip en`',
  message: 'TRANSCRIBE',
  error: 'Set GROQ_API_KEY in .env to enable transcription (free at console.groq.com).',
  failed: 'Could not download the media — it may have expired.',
  message2: 'HTTP {status}',
  empty: 'no text returned',
  message3: '📝 *TRANSCRIPT*\n\n{text}',
  failed2: 'Transcription failed: {error}',
};

const GROQ_KEY = process.env.GROQ_API_KEY;
const GROQ_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';

export default {
  name: 'transcript',
  aliases: ['transcribe', 'totext'],
  category: 'utility',
  description: TEXT.description,
  cooldown: 10_000,

  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';

    const selfMedia = ['audioMessage', 'pttMessage', 'videoMessage', 'documentMessage'].includes(m.type);
    const quoted = m.quoted && ['audioMessage', 'pttMessage', 'videoMessage', 'documentMessage'].includes(m.quoted.type);
    if (!selfMedia && !quoted) {
      return await m.reply.info(
        fill(TEXT.replyHint, { prefix: p }),
        TEXT.message
      );
    }

    if (!GROQ_KEY) {
      return await m.reply.error(TEXT.error);
    }

    await withReactionStatus(m, async () => {
      try {
        const buffer = selfMedia ? await m.download() : await m.quoted.download();
        if (!buffer || buffer.length === 0) {
          return await m.reply.error(TEXT.failed);
        }

        const lang = args[0]?.length === 2 ? args[0].toLowerCase() : undefined;
        const ext = (selfMedia ? m.type : m.quoted.type).replace('Message', '').replace('ptt', 'ogg').replace('audio', 'ogg');
        const form = new FormData();
        form.set('file', new Blob([buffer]), `audio.${ext === 'video' ? 'mp4' : ext}`);
        form.set('model', 'whisper-large-v3');
        if (lang) form.set('language', lang);

        const res = await fetch(GROQ_URL, {
          method: 'POST',
          headers: { Authorization: `Bearer ${GROQ_KEY}` },
          body: form,
          signal: AbortSignal.timeout(120_000),
        });
        if (!res.ok) {
          const detail = (await res.json().catch(() => ({})))?.error?.message || fill(TEXT.message2, { status: res.status });
          throw new Error(detail);
        }
        const data = await res.json();
        if (!data.text) throw new Error(TEXT.empty);
        await m.reply(fill(TEXT.message3, { text: data.text.slice(0, 3800) }));
      } catch (err) {
        console.error('[transkrip]', err.message);
        await m.reply.error(fill(TEXT.failed2, { error: err.message }));
      }
    });
  },
};
