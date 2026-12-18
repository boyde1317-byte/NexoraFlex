import { jaky } from '../../lib/webApis.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Make a paper-cut text animation video.',
  usage: 'Usage: `{prefix}paper <text>`',
  failed: 'The animation render failed.',
  renderSucceededButThe: 'Render succeeded but the download failed — try again.',
  paperAnimation: '📜 *Paper animation* — "{text}"',
};

export default {
  name: 'paperanimation',
  aliases: ['paper'],
  category: 'media',
  description: TEXT.description,
  cooldown: 30000,

  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    const text = args.join(' ').trim();
    if (!text) return await m.reply.error(fill(TEXT.usage, { prefix: p }));

    if (!jaky.hasKey()) {
      return await m.reply.error(strings.common.notConfigured);
    }

    await m.react('⏳');
    const res = await jaky.post('/v1/maker/paperanimation', { text }, 240000);
    const url = res.data?.result?.url || res.data?.url;
    if (!res.ok || !url) {
      return await m.reply.error(res.data?.msg || TEXT.failed);
    }

    const buffer = await jaky.download(url);
    if (!buffer) return await m.reply.error(TEXT.renderSucceededButThe);

    return await sock.sendMessage(m.from, {
      video: buffer,
      caption: fill(TEXT.paperAnimation, { text: text.slice(0, 60) }),
    }, { quoted: m });
  },
};
