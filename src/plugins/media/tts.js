import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Convert text to a voice note.',
  invalidConfig: 'Text to speech is not set up correctly. Ask the owner to check it.',
  failed: 'Speech request failed ({responseStatus}).',
  audioTooLarge: 'The generated audio was too large to send.',
  emptyAudio: 'No audio was generated. Please try again.',
  ttsIsTemporarilyUnavailable: 'Text to speech is temporarily unavailable. Ask the owner to check the setup.',
  azureSpeechIsBusy: 'The speech service is busy right now. Try again later.',
  speechGenerationTimedOut: 'Speech generation timed out. Please try again.',
  couldNotGenerateSpeech: 'Could not generate speech right now. Please try again later.',
  usage: 'Usage: `{prefix}tts <text>` — or reply to a text message with `{prefix}tts`.',
  textToSpeechTitle: 'TEXT TO SPEECH',
  textIsTooLong: 'Text is too long. Keep it under {max} characters.',
  ttsIsNotConfigured: 'Text to speech is not set up correctly. Ask the owner to check it.',
  ttsIsNotConfigured2: 'Text to speech is not set up yet. Ask the owner to configure it.',
  thereIsNoSpeakable: 'There is no speakable text in that message.',
};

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
    throw new Error(TEXT.invalidConfig);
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
    const error = new Error(fill(TEXT.failed, { responseStatus: response.status }));
    error.status = response.status;
    throw error;
  }

  const length = Number(response.headers.get('content-length') || 0);
  if (length > MAX_AUDIO_BYTES) throw new Error(TEXT.audioTooLarge);

  const audio = Buffer.from(await response.arrayBuffer());
  if (!audio.length) throw new Error(TEXT.emptyAudio);
  if (audio.length > MAX_AUDIO_BYTES) throw new Error(TEXT.audioTooLarge);
  return audio;
}

function publicError(error) {
  if (error?.status === 401 || error?.status === 403) {
    return TEXT.ttsIsTemporarilyUnavailable;
  }
  if (error?.status === 429) {
    return TEXT.azureSpeechIsBusy;
  }
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    return TEXT.speechGenerationTimedOut;
  }
  return TEXT.couldNotGenerateSpeech;
}

export default {
  name: 'tts',
  aliases: ['speak', 'say'],
  category: 'media',
  description: TEXT.description,
  cooldown: 6000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const text = (Array.isArray(args) ? args.join(' ') : '').trim() || m.quoted?.text?.trim() || '';
    if (!text) {
      return await m.reply.info(fill(TEXT.usage, { prefix: p }), TEXT.textToSpeechTitle);
    }

    if ([...text].length > MAX_INPUT_CHARS) {
      return await m.reply.error(fill(TEXT.textIsTooLong, { max: MAX_INPUT_CHARS }));
    }

    let config;
    try {
      config = getSpeechConfig();
    } catch (error) {
      console.error('[tts] Invalid Azure Speech configuration:', error.message);
      return await m.reply.error(TEXT.ttsIsNotConfigured);
    }
    if (!config) {
      return await m.reply.error(TEXT.ttsIsNotConfigured2);
    }

    const cleanText = [...text].filter(char => {
      const codePoint = char.codePointAt(0);
      return codePoint === 0x09 || codePoint === 0x0A || codePoint === 0x0D
        || (codePoint >= 0x20 && codePoint <= 0xD7FF)
        || (codePoint >= 0xE000 && codePoint <= 0xFFFD)
        || (codePoint >= 0x10000 && codePoint <= 0x10FFFF);
    }).join('').trim();
    if (!cleanText) return await m.reply.error(TEXT.thereIsNoSpeakable);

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
