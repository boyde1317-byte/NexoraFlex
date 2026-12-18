import { jaky } from '../../lib/webApis.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Render a CapCut template with your media.',
  usage: 'Usage: `{prefix}capcut <capcut template link>` while replying to a photo or video',
  noMediaToFill: 'No media to fill the template with — reply to a photo/video, or pass a media URL.',
  failed: 'The CapCut render failed.',
  renderSucceededButThe: 'Render succeeded but the download failed — try again.',
  capCutRenderComplete: '🎬 *CapCut render complete*',
};

/** Dig a download URL out of whatever envelope the API answers with. */
function extractUrl(data) {
  return data?.url
    || data?.result?.url
    || data?.result?.download_url
    || data?.data?.url
    || data?.download_url
    || data?.video_url
    || null;
}

export default {
  name: 'capcut',
  category: 'media',
  description: TEXT.description,
  cooldown: 60000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const template = args[0];
    if (!template || !/^(https?:\/\/|\d+)$/.test(template)) {
      return await m.reply.error(fill(TEXT.usage, { prefix: p }));
    }

    if (!jaky.hasKey()) {
      return await m.reply.error(strings.common.notConfigured);
    }

    // media: explicit URL arg > quoted/replied media > own media
    let mediaUrl = null;
    if (args[1] && /^https?:\/\//.test(args[1])) {
      mediaUrl = args[1];
    } else {
      try {
        const hasMedia = m.hasMedia || m.quoted?.message;
        if (hasMedia) {
          const buffer = await (m.hasMedia ? m.download() : m.quoted.download());
          if (buffer) {
            const ext = m.hasMedia && !m.quoted ? '' : '';
            const up = await jaky.uploadMedia(buffer, `fill.${ext || 'jpg'}`);
            if (up.ok) mediaUrl = up.url;
          }
        }
      } catch (_) { /* fall through to the no-media error */ }
    }

    if (!mediaUrl) {
      return await m.reply.error(TEXT.noMediaToFill);
    }

    await m.react('⏳');
    const body = /^https?:\/\//.test(template)
      ? { url: template, media: mediaUrl }
      : { templateId: template, media: mediaUrl };
    const res = await jaky.post('/v1/maker/capcut', body, 480000);

    const url = extractUrl(res.data);
    if (!res.ok || !url) {
      return await m.reply.error(res.data?.msg || TEXT.failed);
    }

    const buffer = await jaky.download(url, 240000);
    if (!buffer) return await m.reply.error(TEXT.renderSucceededButThe);

    return await sock.sendMessage(m.from, {
      video: buffer,
      caption: TEXT.capCutRenderComplete,
    }, { quoted: m });
  },
};
