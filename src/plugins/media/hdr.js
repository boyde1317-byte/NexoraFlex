import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Upscale an image 4x.',
  failed: 'Failed to upload image',
  upscaleTimedOut: 'Upscale timed out',
  sendReplyToA: 'Send/reply to a photo with the caption {prefix}hdr',
  couldNotDownloadThe: 'Could not download the image — it may have expired.',
  upscalerReturnedNoDownload: 'Upscaler returned no download link',
  hereIsTheResult: 'Here is the result — upscaled 4x.',
};

const UPLOAD_URL = 'https://get1.imglarger.com/api/UpscalerNew/UploadNew';
const STATUS_URL = 'https://get1.imglarger.com/api/UpscalerNew/CheckStatusNew';
const SCALE = 4;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function upscale(buffer, scale = SCALE) {
  const form = new FormData();
  form.append('myfile', new Blob([buffer], { type: 'image/jpeg' }), `${Date.now()}.jpg`);
  form.append('scaleRadio', String(scale));

  const upload = await fetch(UPLOAD_URL, {
    method: 'POST',
    headers: { Origin: 'https://imgupscaler.com' },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  if (!upload.ok) throw new Error(TEXT.failed);
  const uploadData = await upload.json();

  for (let i = 0; i < 20; i++) {
    const check = await fetch(STATUS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: uploadData?.data?.code, scaleRadio: scale }),
      signal: AbortSignal.timeout(30_000),
    });
    const result = await check.json();
    if (result?.data?.status === 'success') return result;
    await sleep(5000);
  }
  throw new Error(TEXT.upscaleTimedOut);
}

export default {
  name: 'hdr',
  aliases: [],
  category: 'media',
  description: TEXT.description,
  cooldown: 10000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    const quoted = m.quoted ? m.quoted : m;
    const mime = quoted?.mimetype || quoted?.msg?.mimetype || '';
    const isImage = quoted?.type === 'imageMessage' || /image/.test(mime);
    if (!isImage) {
      return await m.reply(fill(TEXT.sendReplyToA, { prefix: p }));
    }
    try {
      const media = await quoted.download();
      if (!media?.length) return await m.reply.error(TEXT.couldNotDownloadThe);
      const res = await upscale(media, SCALE);
      const url = res?.data?.downloadUrls?.[0];
      if (!url) throw new Error(TEXT.upscalerReturnedNoDownload);
      await sock.sendMessage(m.from, { image: { url }, caption: TEXT.hereIsTheResult }, { quoted: m });
    } catch (e) {
      console.error('[hdr]', e.message);
      await m.reply.error(fill(strings.common.failedAction, { action: 'Upscale', error: e.message }));
    }
  },
};
