/**
 * playtest.js — owner-only Airich song download probe.
 *
 * Usage: .playtest <song name or YouTube URL>
 *
 * The command downloads and normalizes the track, uploads the audio and cover
 * through Baileys, then sends the complete Airich mutation envelope:
 * unifiedResponseMutation + jarvis_envelope + resource references.
 */
import crypto from 'node:crypto';
import { prepareWAMessageMedia } from 'baileys';
import { AIRich } from '../../lib/NIXCODE.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { isUrl, youtubeSearch, youtubeAudioBuffer, whatsappAudioBuffer } from '../../lib/downloader.js';

const safeResourcePart = (value) => String(value || 'track')
  .replace(/[^a-z0-9._-]+/gi, '_')
  .slice(0, 80) || 'track';

export default {
  name: 'playtest',
  aliases: ['airichplaytest', 'testplay'],
  category: 'owner',
  description: 'Download a song and test the Airich media mutation envelope.',
  permissions: { owner: true },
  cooldown: 15000,

  execute: async ({ m, sock, args }) => {
    const query = args.join(' ').trim();
    if (!query) {
      return m.reply('Usage: `.playtest <song name or YouTube URL>`');
    }

    try {
      await m.reply('Searching and preparing the song…');

      let sourceUrl = query;
      let searchResult = null;
      if (!isUrl(query)) {
        [searchResult] = await youtubeSearch(query);
        if (!searchResult?.url) throw new Error('No song found for that search.');
        sourceUrl = searchResult.url;
      }

      const audio = await youtubeAudioBuffer(sourceUrl);
      const playable = await whatsappAudioBuffer(audio.buffer, audio.mimetype);
      const title = audio.title || searchResult?.title || query;
      const artist = audio.author || searchResult?.author || 'Unknown artist';
      const coverUrl = audio.thumbnail || searchResult?.thumbnail || ASSET_URLS.thumbnail;
      const testId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      const root = `sandbox://workspace/nexora-playtest/${testId}`;

      const { audioMessage } = await prepareWAMessageMedia(
        { audio: playable.buffer, mimetype: playable.mimetype || 'audio/mpeg', ptt: false },
        { upload: sock.waUploadToServer }
      );
      const { imageMessage } = await prepareWAMessageMedia(
        { image: { url: coverUrl } },
        { upload: sock.waUploadToServer }
      );

      const audioResource = `${root}/${safeResourcePart(title)}.mp3`;
      const coverResource = `${root}/cover.jpg`;
      const rich = new AIRich(sock).setTitle(`${title} — ${artist}`);
      const audioRef = rich.addJarvisMedia({
        resource: audioResource,
        media: audioMessage,
        filename: `${safeResourcePart(title)}.mp3`,
        mediaType: 'audio',
        sizeBytes: playable.buffer.length,
      });
      const coverRef = rich.addJarvisMedia({
        resource: coverResource,
        media: imageMessage,
        filename: 'cover.jpg',
        mediaType: 'image',
      });

      rich.addText(
        `✦ **NOW PLAYING** ✦\n\n` +
        `**🎵 ${title}**\n` +
        `🎤 ${artist}\n` +
        `⏱ ${audio.duration || searchResult?.duration || 'Unknown'}\n\n` +
        `![${title} — ${artist}](${audioResource})\n\n` +
        `![Cover](${coverResource})\n\n` +
        `Airich media records: **2**\n` +
        `Audio ID: \`${audioRef.id}\`\n` +
        `Cover ID: \`${coverRef.id}\``
      );

      await rich.send(m.from, { quoted: m });
    } catch (error) {
      console.error('[playtest]', error);
      return m.reply.error(`Playtest failed: ${error?.message || error}`);
    }
  },
};
