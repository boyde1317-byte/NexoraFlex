/**
 * fotolive.js — .fotolive — turn a video into a WhatsApp "Live Photo".
 *
 * A Live Photo is two messages tied together by the association proto:
 *  - the parent is an image (the video's first frame) carrying
 *    `contextInfo.pairedMediaType: 5`
 *  - the child is the video carrying `contextInfo.pairedMediaType: 6` and a
 *    `messageContextInfo.messageAssociation` of type 12 that points at the
 *    parent's key.
 *
 * A client that understands the pair paints one tile that moves when held;
 * anything else shows a normal photo followed by a normal video, so the pair
 * degrades instead of failing. The parent key must be the key of the message
 * actually sent, which is why the relay passes `messageId: parent.key.id`.
 *
 * Usage:
 *   .fotolive                     with a video quoted
 *   .fotolive                     as the caption of a video
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { generateWAMessageFromContent, prepareWAMessageMedia } from 'baileys';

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
  description: 'Turn a video into a Live Photo (still + motion paired into one tile). Usage: .fotolive as a video caption, or reply to a video',
  cooldown: 20000,
  execute: async ({ m, sock }) => {
    const source = videoSource(m);
    if (!source) {
      return await m.reply(
        `Send a video with \`${'fotolive'}\` as the caption, or reply to a video with \`.fotolive\`.`,
      );
    }

    await m.react('🕕').catch(() => {});

    try {
      const videoBuffer = await source.download();
      if (!videoBuffer?.length) throw new Error('could not read that video');
      if (videoBuffer.length > MAX_VIDEO_BYTES) {
        throw new Error(`that video is ${(videoBuffer.length / 1024 / 1024).toFixed(1)}MB, the limit is 16MB`);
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

      if (!imageUpload?.imageMessage) throw new Error('the still frame could not be uploaded');
      if (!videoUpload?.videoMessage) throw new Error('the video could not be uploaded');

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
      await m.reply.error?.(`Could not make the Live Photo: ${err.message}`);
    }
  },
};
