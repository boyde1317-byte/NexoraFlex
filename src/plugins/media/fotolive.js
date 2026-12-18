import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { generateWAMessageFromContent, prepareWAMessageMedia } from 'baileys';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Turn a video into a Live Photo (still + motion paired into one tile).',
  sendAVideoWith: 'Send a video with `fotolive` as the caption, or reply to a video with `{prefix}fotolive`.',
  couldNotReadThat: 'Could not read that video.',
  thatVideoIsMb: 'That video is {sizeMb} MB. The limit is {maxMb} MB.',
  theStillFrameCould: 'The still frame could not be uploaded.',
  theVideoCouldNot: 'The video could not be uploaded.',
  couldNotMakeThe: 'Could not make the Live Photo: {error}',
};

const execFileAsync = promisify(execFile);

/** Association type for the child of a paired media message (WAProto). */
const PAIRED_MEDIA_ASSOCIATION = 12;
/** pairedMediaType values: 5 = parent (still), 6 = child (motion). */
const PAIRED_PARENT = 5;
const PAIRED_CHILD = 6;
/** WhatsApp's video ceiling; anything larger is rejected at upload anyway. */
const MAX_VIDEO_BYTES = 16 * 1024 * 1024;

/** The quoted video, or the command message itself when it carries one. */
function videoSource(m) {
  const quoted = m.quoted;
  if (quoted) {
    const node = quoted.message?.videoMessage || quoted.message?.ptvMessage;
    if (node) return { node, download: () => quoted.download() };
  }
  const own = m.message?.videoMessage || m.msg;
  if (own && /video/.test(own.mimetype || '') && typeof m.download === 'function') {
    return { node: own, download: () => m.download() };
  }
  return null;
}

/** First frame of the video as a JPEG, capped at 1600px on the long edge. */
async function firstFrame(videoBuffer) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nexora-fotolive-'));
  const input = path.join(dir, 'input.mp4');
  const output = path.join(dir, 'frame.jpg');
  try {
    await fs.writeFile(input, videoBuffer);
    await execFileAsync('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', input,
      '-frames:v', '1',
      '-vf', "scale='min(1600,iw)':-2",
      '-q:v', '2',
      output,
    ], { maxBuffer: 1024 * 1024 });
    return await fs.readFile(output);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

/**
 * Pure payload builder for the child message, kept separate so the association
 * shape can be asserted without a socket.
 */
export function buildPairedVideoMessage({ videoMessage, parentKey }) {
  if (!videoMessage) throw new TypeError('An uploaded videoMessage is required');
  if (!parentKey?.id) throw new TypeError('parentMessageKey with an id is required');
  return {
    videoMessage: {
      ...videoMessage,
      contextInfo: { pairedMediaType: PAIRED_CHILD, statusSourceType: 0 },
    },
    messageContextInfo: {
      messageAssociation: {
        associationType: PAIRED_MEDIA_ASSOCIATION,
        parentMessageKey: parentKey,
      },
    },
  };
}

export default {
  name: 'fotolive',
  aliases: ['livephoto'],
  category: 'media',
  description: TEXT.description,
  cooldown: 20000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    const source = videoSource(m);
    if (!source) {
      return await m.reply(
        fill(TEXT.sendAVideoWith, { prefix: p }),
      );
    }

    await m.react('🕕').catch(() => {});

    try {
      const videoBuffer = await source.download();
      if (!videoBuffer?.length) throw new Error(TEXT.couldNotReadThat);
      if (videoBuffer.length > MAX_VIDEO_BYTES) {
        throw new Error(fill(TEXT.thatVideoIsMb, { sizeMb: (videoBuffer.length / 1024 / 1024).toFixed(1), maxMb: MAX_VIDEO_BYTES / 1024 / 1024 }));
      }

      // The video upload and the frame extraction are independent, so they
      // start together; the still upload waits for the frame.
      const [stillBuffer, videoUpload] = await Promise.all([
        firstFrame(videoBuffer),
        prepareWAMessageMedia({ video: videoBuffer }, { upload: sock.waUploadToServer }),
      ]);
      const imageUpload = await prepareWAMessageMedia(
        { image: stillBuffer },
        { upload: sock.waUploadToServer },
      );

      if (!imageUpload?.imageMessage) throw new Error(TEXT.theStillFrameCould);
      if (!videoUpload?.videoMessage) throw new Error(TEXT.theVideoCouldNot);

      const parent = generateWAMessageFromContent(
        m.from,
        {
          imageMessage: {
            ...imageUpload.imageMessage,
            contextInfo: { pairedMediaType: PAIRED_PARENT, statusSourceType: 0 },
          },
        },
        { userJid: sock.user?.id || '0@s.whatsapp.net' },
      );
      await sock.relayMessage(m.from, parent.message, { messageId: parent.key.id });

      await sock.relayMessage(
        m.from,
        buildPairedVideoMessage({ videoMessage: videoUpload.videoMessage, parentKey: parent.key }),
        {},
      );

      await m.react('✅').catch(() => {});
    } catch (err) {
      console.error('[fotolive] failed:', err.message);
      await m.react('❌').catch(() => {});
      await m.reply.error?.(fill(TEXT.couldNotMakeThe, { error: err.message }));
    }
  },
};
