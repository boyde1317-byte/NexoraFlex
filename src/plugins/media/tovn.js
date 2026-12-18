import path from 'path';
import fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Convert audio or video into a WhatsApp voice note.',
  ffmpegProducedNoOutput: 'Conversion produced no output.',
  convertsAudioOrVideo: 'Converts audio or video into a voice-note bubble.\n\nReply to an audio/video with `{prefix}tovn`, or send one with the caption `{prefix}tovn`.',
  toVoiceNoteTitle: 'TO VOICE NOTE',
  couldNotDownloadThe: 'Could not download the media — it may have expired.',
  failed: 'Conversion failed: {error}.',
};

const execFileAsync = promisify(execFile);

/** Encode any media buffer into a ptt-ready opus/ogg buffer via ffmpeg. */
export async function encodeVoiceNote(inputBuffer, inputExt) {
  const tempDir = path.join(process.cwd(), 'temp');
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  const stamp = Date.now() + Math.floor(Math.random() * 1000);
  const inputPath = path.join(tempDir, `tovn_in_${stamp}.${inputExt}`);
  const outputPath = path.join(tempDir, `tovn_out_${stamp}.ogg`);

  try {
    fs.writeFileSync(inputPath, inputBuffer);
    await execFileAsync('ffmpeg', [
      '-y',
      '-i', inputPath,
      '-vn',
      '-c:a', 'libopus',
      '-b:a', '128k',
      '-ar', '48000',
      '-ac', '1',
      '-application', 'voip',
      outputPath,
    ], { timeout: 120_000 });
    if (!fs.existsSync(outputPath)) throw new Error(TEXT.ffmpegProducedNoOutput);
    return fs.readFileSync(outputPath);
  } finally {
    fs.rmSync(inputPath, { force: true });
    fs.rmSync(outputPath, { force: true });
  }
}

export default {
  name: 'tovn',
  aliases: ['voice', 'voice-note'],
  category: 'media',
  description: TEXT.description,
  cooldown: 8000,

  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';

    const selfAudio = m.type === 'audioMessage' || m.type === 'pttMessage';
    const selfVideo = m.type === 'videoMessage';
    const quotedAudio = m.quoted && (m.quoted.type === 'audioMessage' || m.quoted.type === 'pttMessage');
    const quotedVideo = m.quoted && m.quoted.type === 'videoMessage';

    if (!selfAudio && !selfVideo && !quotedAudio && !quotedVideo) {
      return await m.reply.info(
        fill(TEXT.convertsAudioOrVideo, { prefix: p }),
        TEXT.toVoiceNoteTitle
      );
    }

    await withReactionStatus(m, async () => {
      try {
        const isVideo = selfVideo || quotedVideo;
        const buffer = selfAudio || selfVideo ? await m.download() : await m.quoted.download();
        if (!buffer || buffer.length === 0) {
          return await m.reply.error(TEXT.couldNotDownloadThe);
        }
        const vnBuffer = await encodeVoiceNote(buffer, isVideo ? 'mp4' : 'mp3');
        await sock.sendMessage(m.from, {
          audio: vnBuffer,
          ptt: true,
          mimetype: 'audio/ogg; codecs=opus',
        }, { quoted: m });
      } catch (err) {
        console.error('[tovn]', err.message);
        return await m.reply.error(fill(TEXT.failed, { error: err.message }));
      }
    });
  },
};
