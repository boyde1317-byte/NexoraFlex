import { getAiClient } from '../../assets/aiClient.js';
import { baileysBridge } from '../../core/baileysBridge.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Reply to a voice note to get it back rewritten in a style, as a new voice note.',
  failed: 'Transcription failed ({status}). Please try again.',
  theVoiceNoteWas: 'The voice note was silent — nothing to remix.',
  failed2: 'Voice generation failed ({status}).',
  remixAVoiceNote: '🎤 *REMIX A VOICE NOTE*\n\nReply to a voice note with `{prefix}remix <style>`:\n\n{keys}\n\nExample: reply to a rambling voice note with `{prefix}remix corporate` 😌',
  remixTitle: 'REMIX',
  remixNeedsGroqApi: '*Remix needs GROQ_API_KEY set* — grab a free key at console.groq.com and add it to the bot\'s environment.',
  pickAStyleExample: 'Pick a style: {keys}\n\nExample: `{prefix}remix {keys2}` (reply to a voice note).',
  couldNotDownloadThat: 'Could not download that voice note — it may have expired. Ask them to send it again.',
  theRewriteCameBack: 'The rewrite came back empty — try again.',
  voiceNote: 'voice note',
  remixed: '🎤 *REMIXED — {styleName}*\n\n"{rewritten}"\n\n_{target} · voice synthesis unavailable, text mode_',
  failed3: 'Remix failed: {errorMessage}',
};

const STYLES = {
  shakespeare: 'Rewrite this as if William Shakespeare dictated it to a friend. Early Modern English, dramatic flourish, thee/thou/thy. Keep it roughly the same length.',
  corporate:   'Rewrite this as a soul-crushing corporate email. Buzzwords, "circling back", passive aggression, ending with a fake-positive close. Keep it short.',
  genz:        'Rewrite this in maximal Gen Z internet speak. Lowercase, slang, zero punctuation energy, emoji sparingly but devastatingly. Keep it short.',
  pirate:      'Rewrite this as a pirate captain briefing the crew. Arr, nautical threats, dramatic pauses. Keep it roughly the same length.',
  yoda:        'Rewrite this as Yoda explaining it to a young Jedi. Inverted grammar, wisdom, hmm. Keep it short.',
  gordon:      'Rewrite this as an angry British celebrity chef yelling about it in a kitchen. Insults about the state of the kitchen, but keep it PG. Keep it short.',
};

const GROQ_BASE = 'https://api.groq.com/openai/v1';
const STT_MODEL = 'whisper-large-v3';

async function groqTranscribe(buffer, key) {
  const fd = new FormData();
  fd.append('file', new Blob([buffer], { type: 'audio/ogg' }), 'voice.ogg');
  fd.append('model', STT_MODEL);
  fd.append('response_format', 'json');
  const res = await fetch(`${GROQ_BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: fd,
    signal: AbortSignal.timeout(25000), // hung STT calls otherwise block forever
  });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(fill(TEXT.failed, { status: res.status }));
  }
  const data = await res.json();
  if (!data.text || !data.text.trim()) throw new Error(TEXT.theVoiceNoteWas);
  return data.text.trim();
}

/**
 * Keyless neural TTS via Google Translate: split into sentence chunks
 * (endpoint caps ~200 chars per request), fetch each chunk's mp3 and
 * concatenate — mp3 frames join cleanly into one playable file.
 * Returns null on any failure so the caller falls back to text mode.
 */
async function synthSpeech(text) {
  const clean = text.replace(/[*_`~#>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 2500);
  if (!clean) return null;
  // Sentence-ish chunking with a 200-char hard ceiling
  const rough = clean.match(/[^.!?\n]+[.!?]?/g) || [clean];
  const chunks = [];
  for (const r of rough) {
    const t = r.trim();
    if (!t) continue;
    if (t.length <= 200) { chunks.push(t); continue; }
    for (let i = 0; i < t.length; i += 190) chunks.push(t.slice(i, i + 190));
  }
  const parts = [];
  for (const chunk of chunks.slice(0, 20)) {
    const url =
      'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en&q=' +
      encodeURIComponent(chunk);
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      signal: AbortSignal.timeout(15000), // TTS chunk guard
    });
    if (!res.ok) throw new Error(fill(TEXT.failed2, { status: res.status }));
    parts.push(Buffer.from(await res.arrayBuffer()));
  }
  const out = Buffer.concat(parts);
  return out.length > 1000 ? out : null;
}

export default {
  name: 'remix',
  aliases: ['style', 'redub'],
  category: 'media',
  description: TEXT.description,
  cooldown: 30000,
  async execute({ m, sock, args, prefix }) {
    const p = prefix || '.';
    const groqKey = process.env.GROQ_API_KEY;

    
    const target = m.quoted?.type === 'audioMessage' ? m.quoted : (m.type === 'audioMessage' ? m : null);
    if (!target) {
      return await m.reply.info(
        fill(TEXT.remixAVoiceNote, { prefix: p, keys: Object.keys(STYLES).map(s => `• \`${s}\``).join('\n') }),
        TEXT.remixTitle
      );
    }
    if (!groqKey) {
      return await m.reply.error(TEXT.remixNeedsGroqApi);
    }

    const styleName = (args[0] || '').toLowerCase();
    if (!styleName || !STYLES[styleName]) {
      return await m.reply.info(
        fill(TEXT.pickAStyleExample, { keys: Object.keys(STYLES).map(s => `\`${s}\``).join(' · '), prefix: p, keys2: Object.keys(STYLES)[0] }),
        TEXT.remixTitle
      );
    }

    await m.react('🎙️');
    try {
      // 1. Download the voice note
      const buffer = await target.download().catch(() => null);
      if (!buffer || !buffer.length) throw new Error(TEXT.couldNotDownloadThat);

      // 2. Transcribe
      const transcript = await groqTranscribe(buffer, groqKey);

      // 3. Rewrite via the proven aiClient provider walk
      const ai = getAiClient();
      const prompt =
        `${STYLES[styleName]}\n\n---\nTranscript of the voice note (may have transcription noise, infer intent):\n"${transcript.slice(0, 3000)}"\n---\n` +
        `Output ONLY the rewritten speech, no preamble, no quotes, no stage directions.`;
      // Model name in the proven summary.js convention: the aiClient
      // adapter maps/ignores it per provider (its provider walk is what
      // actually picks the working model).
      const res = await ai.models.generateContent({ model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b', contents: prompt });
      const rewritten = (res.text || '').trim();
      if (!rewritten) throw new Error(TEXT.theRewriteCameBack);

      // 4. TTS — fall back to text if the voice fails
      let voiceBuffer = null;
      try {
        voiceBuffer = await synthSpeech(rewritten);
      } catch (ttsErr) {
        console.warn('[remix] TTS failed, delivering text:', ttsErr.message || ttsErr);
      }

      if (voiceBuffer && voiceBuffer.length > 1000) {
        await baileysBridge.sendMedia(sock, m.from, {
          type: 'audio',
          buffer: voiceBuffer,
          mimetype: 'audio/mpeg',
          ptt: true,
        }, { quoted: m });
      } else {
        await m.reply(
          fill(TEXT.remixed, { styleName: styleName.toUpperCase(), rewritten: rewritten, target: TEXT.voiceNote })
        );
      }
    } catch (err) {
      console.error('[remix] error:', err.message || err);
      return await m.reply.error(fill(TEXT.failed3, { errorMessage: err.message || err }));
    }
  },
};
