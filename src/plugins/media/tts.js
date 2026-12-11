/**
 * tts.js — Azure Speech text-to-speech voice note.
 *
 * Required environment:
 *   AZURE_SPEECH_KEY    Speech resource key
 *   AZURE_SPEECH_REGION Speech resource region (for example: eastus)
 * Optional:
 *   AZURE_SPEECH_VOICE  Neural voice; defaults to en-US-JennyNeural
 *
 * Usage: .tts <text> (or reply to a text message with .tts)
 */
const MAX_INPUT_CHARS = 2000;
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const OUTPUT_FORMAT = 'ogg-24khz-16bit-mono-opus';
const DEFAULT_VOICE = 'en-US-JennyNeural';

const escapeXml = text => text.replace(/[&<>"']/g, char => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
}[char]));

function getSpeechConfig() {
  const key = process.env.AZURE_SPEECH_KEY?.trim();
  const region = process.env.AZURE_SPEECH_REGION?.trim();
  const voice = (process.env.AZURE_SPEECH_VOICE || DEFAULT_VOICE).trim();

  if (!key || !region) return null;
  if (!/^[a-z0-9-]+$/i.test(region) || !/^[a-z0-9-]+$/i.test(voice)) {
    throw new Error('Invalid Azure Speech region or voice configuration.');
  }

  return { key, region, voice };
}

async function synthesize(text, { key, region, voice }) {
  const locale = voice.split('-').slice(0, 2).join('-');
  const ssml = `<speak version="1.0" xml:lang="${locale}"><voice name="${voice}">${escapeXml(text)}</voice></speak>`;
  const response = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'application/ssml+xml; charset=utf-8',
      'X-Microsoft-OutputFormat': OUTPUT_FORMAT,
      'User-Agent': 'NexoraFlex TTS',
    },
    body: ssml,
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    const error = new Error(`Azure Speech request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }

  const length = Number(response.headers.get('content-length') || 0);
  if (length > MAX_AUDIO_BYTES) throw new Error('Azure Speech audio response exceeded the size limit.');

  const audio = Buffer.from(await response.arrayBuffer());
  if (!audio.length) throw new Error('Azure Speech returned an empty audio response.');
  if (audio.length > MAX_AUDIO_BYTES) throw new Error('Azure Speech audio response exceeded the size limit.');
  return audio;
}

function publicError(error) {
  if (error?.status === 401 || error?.status === 403) {
    return 'TTS is temporarily unavailable because the Azure Speech credentials need attention.';
  }
  if (error?.status === 429) {
    return 'Azure Speech is busy or its free quota has been reached. Try again later.';
  }
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    return 'Speech generation timed out. Please try again.';
  }
  return 'Could not generate speech right now. Please try again later.';
}

export default {
  name: 'tts',
  aliases: ['speak', 'say'],
  category: 'media',
  description: 'Convert text to an Azure Neural voice note. Usage: .tts <text>',
  cooldown: 6000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const text = (Array.isArray(args) ? args.join(' ') : '').trim() || m.quoted?.text?.trim() || '';
    if (!text) {
      return await m.reply.info(`Usage: \`${p}tts <text>\` — or reply to a text message with \`${p}tts\`.`, 'TEXT TO SPEECH');
    }

    if ([...text].length > MAX_INPUT_CHARS) {
      return await m.reply.error(`Text is too long. Keep it under ${MAX_INPUT_CHARS} characters.`);
    }

    let config;
    try {
      config = getSpeechConfig();
    } catch (error) {
      console.error('[tts] Invalid Azure Speech configuration:', error.message);
      return await m.reply.error('TTS is not configured correctly. Ask the bot owner to check the Azure Speech settings.');
    }
    if (!config) {
      return await m.reply.error('TTS is not configured yet. Ask the bot owner to set up Azure Speech.');
    }

    const cleanText = [...text].filter(char => {
      const codePoint = char.codePointAt(0);
      return codePoint === 0x09 || codePoint === 0x0A || codePoint === 0x0D
        || (codePoint >= 0x20 && codePoint <= 0xD7FF)
        || (codePoint >= 0xE000 && codePoint <= 0xFFFD)
        || (codePoint >= 0x10000 && codePoint <= 0x10FFFF);
    }).join('').trim();
    if (!cleanText) return await m.reply.error('There is no speakable text in that message.');

    try {
      const audio = await synthesize(cleanText, config);
      return await sock.sendMessage(m.from, {
        audio,
        mimetype: 'audio/ogg; codecs=opus',
        ptt: true,
      }, { quoted: m });
    } catch (error) {
      console.warn('[tts] Azure Speech synthesis failed:', error.message || error);
      return await m.reply.error(publicError(error));
    }
  },
};
