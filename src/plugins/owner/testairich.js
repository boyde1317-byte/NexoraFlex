/**
 * testairich.js — owner-only Airich media mutation probe.
 *
 * Usage: reply to an audio message with .testairich [title]
 *
 * The command downloads the quoted audio, uploads it again through Baileys,
 * uploads the configured cover image, and sends the complete Airich envelope:
 * unifiedResponseMutation + jarvis_envelope + resource references.
 */
import crypto from 'crypto';
import { downloadMediaMessage, prepareWAMessageMedia } from 'baileys';
import { AIRich } from '../../lib/NIXCODE.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';

function unwrapMessage(value) {
  return value?.audioMessage || value?.imageMessage || value?.videoMessage || value?.documentMessage || value;
}

export default {
  name: 'testairich',
  aliases: ['airichtest', 'testairichmedia'],
  category: 'owner',
  description: 'Test the Airich media mutation envelope with quoted audio.',
  permissions: { owner: true },
  cooldown: 10000,

  execute: async ({ m, sock, args }) => {
    const quoted = m.quoted;
    const quotedMessage = unwrapMessage(quoted?.message || quoted?.msg || quoted);
    if (!quoted || !quotedMessage?.audioMessage) {
      return m.reply(
        'Usage: reply to an audio message with `.testairich [title]`\n\n' +
        'The command re-uploads the quoted audio and sends the Airich mutation envelope.'
      );
    }

    const title = args.join(' ').trim() || quotedMessage.audioMessage.fileName || 'Airich audio test';
    const testId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const root = `sandbox://workspace/nexora-airich-test/${testId}`;

    try {
      await m.reply('Preparing fresh WhatsApp media metadata…');
      const audioBuffer = await downloadMediaMessage(quoted?.fakeObj || quoted, 'buffer', {});
      if (!audioBuffer?.length) throw new Error('The quoted audio could not be downloaded');

      const { audioMessage } = await prepareWAMessageMedia(
        {
          audio: audioBuffer,
          mimetype: quotedMessage.audioMessage.mimetype || 'audio/mpeg',
          ptt: false,
        },
        { upload: sock.waUploadToServer }
      );
      const { imageMessage } = await prepareWAMessageMedia(
        { image: { url: ASSET_URLS.thumbnail } },
        { upload: sock.waUploadToServer }
      );

      const audioResource = `${root}/${title.replace(/[^a-z0-9._-]+/gi, '_').slice(0, 80) || 'track'}.audio`;
      const coverResource = `${root}/cover.jpg`;
      const rich = new AIRich(sock).setTitle('Airich media mutation test');
      const audioRef = rich.addJarvisMedia({
        resource: audioResource,
        media: audioMessage,
        filename: 'track.audio',
        mediaType: 'audio',
        sizeBytes: audioBuffer.length,
      });
      const coverRef = rich.addJarvisMedia({
        resource: coverResource,
        media: imageMessage,
        filename: 'cover.jpg',
        mediaType: 'image',
      });

      rich.addText(
        `✦ **AIRICH MEDIA TEST** ✦\n\n` +
        `**🎵 ${title}**\n\n` +
        `Audio: ⁨${audioResource}⁩\n` +
        `![${title}](${audioResource})\n\n` +
        `Cover: ⁨${coverResource}⁩\n` +
        `![Cover](${coverResource})\n\n` +
        `Mutation records: **2**\n` +
        `Audio ID: \`${audioRef.id}\`\n` +
        `Cover ID: \`${coverRef.id}\``
      );
      await rich.send(m.from, { quoted: m });
    } catch (error) {
      console.error('[testairich]', error);
      return m.reply.error(`Airich test failed: ${error?.message || error}`);
    }
  },
};
