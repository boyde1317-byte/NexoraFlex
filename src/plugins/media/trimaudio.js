import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Trim replied audio to a duration.',
  ffmpegProducedAnEmpty: 'Trimming produced an empty file.',
  replyToAn: 'Reply to an audio or voice note with `{prefix}trimaudio <duration>`.\n\nExamples: `{prefix}trimaudio 40`, `{prefix}trimaudio 10s`, `{prefix}trimaudio 1m30s`, or `{prefix}trimaudio 02:15`.\nMaximum requested duration: {max} minutes.',
  trimAudioTitle: 'TRIM AUDIO',
  replyToAn2: 'Reply to an audio file or voice note with `{prefix}trimaudio {seconds}s`.',
  couldNotDownloadThat: 'Could not download that audio — it may have expired.',
  failed: 'Audio trimming failed: {errorMessage}.',
};

const execFileAsync = promisify(execFile);
const MAX_TRIM_SECONDS = 60 * 60;

export function parseTrimSeconds(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) return null;

  if (/^\d+(?::\d{1,2}){1,2}$/.test(raw)) {
    const fields = raw.split(':').map(Number);
    if (fields.length === 2) return fields[0] * 60 + fields[1];
    return fields[0] * 3600 + fields[1] * 60 + fields[2];
  }

  if (/^\d+(?:\.\d+)?$/.test(raw)) return Number(raw);

  const compact = raw.replace(/\s+/g, '');
  if (!/^(?:\d+(?:\.\d+)?h)?(?:\d+(?:\.\d+)?m)?(?:\d+(?:\.\d+)?s)?$/.test(compact)) return null;
  const matches = [...compact.matchAll(/(\d+(?:\.\d+)?)([hms])/g)];
  if (!matches.length) return null;
  return matches.reduce((total, [, amount, unit]) => (
    total + Number(amount) * (unit === 'h' ? 3600 : unit === 'm' ? 60 : 1)
  ), 0);
}

export async function trimAudio(input, seconds) {
  const tempDir = path.join(process.cwd(), 'temp');
  fs.mkdirSync(tempDir, { recursive: true });
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const inputPath = path.join(tempDir, `trimaudio_in_${stamp}`);
  const outputPath = path.join(tempDir, `trimaudio_out_${stamp}.mp3`);

  try {
    fs.writeFileSync(inputPath, input);
    await execFileAsync('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', inputPath,
      '-map', '0:a:0',
      '-t', String(seconds),
      '-vn',
      '-c:a', 'libmp3lame',
      '-b:a', '128k',
      outputPath,
    ], { timeout: 120_000, maxBuffer: 2 * 1024 * 1024 });
    const output = fs.readFileSync(outputPath);
    if (!output.length) throw new Error(TEXT.ffmpegProducedAnEmpty);
    return output;
  } finally {
    fs.rmSync(inputPath, { force: true });
    fs.rmSync(outputPath, { force: true });
  }
}

export default {
  name: 'trimaudio',
  aliases: ['trim audio', 'audiotrim'],
  category: 'media',
  description: TEXT.description,
  cooldown: 8000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const seconds = parseTrimSeconds(args.join(' '));
    if (!seconds || !Number.isFinite(seconds) || seconds <= 0 || seconds > MAX_TRIM_SECONDS) {
      return m.reply.info(
        fill(TEXT.replyToAn, { prefix: p, max: MAX_TRIM_SECONDS / 60 }),
        TEXT.trimAudioTitle
      );
    }

    const directAudio = m.type === 'audioMessage' || m.type === 'pttMessage';
    const quotedAudio = m.quoted && (m.quoted.type === 'audioMessage' || m.quoted.type === 'pttMessage');
    if (!directAudio && !quotedAudio) {
      return m.reply(fill(TEXT.replyToAn2, { prefix: p, seconds: seconds }));
    }

    await withReactionStatus(m, async () => {
      try {
        const input = directAudio ? await m.download() : await m.quoted.download();
        if (!input?.length) return m.reply.error(TEXT.couldNotDownloadThat);
        const output = await trimAudio(input, seconds);
        await sock.sendMessage(m.from, {
          audio: output,
          mimetype: 'audio/mpeg',
          fileName: `trimmed-${Math.round(seconds)}s.mp3`,
          ptt: false,
        }, { quoted: m });
      } catch (error) {
        console.error('[trimaudio]', error.message || error);
        return m.reply.error(fill(TEXT.failed, { errorMessage: error.message || error }));
      }
    });
  },
};
