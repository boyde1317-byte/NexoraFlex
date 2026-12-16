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
import { readFile } from 'node:fs/promises';
import { prepareWAMessageMedia } from 'baileys';
import { AIRich } from '../../lib/NIXCODE.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { isUrl } from '../../lib/downloader.js';
import { buildNowPlayingArt } from '../../lib/nowPlayingArt.js';
import { cleanupDownload, ytdlpDownload } from '../../lib/ytdlp.js';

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

      // Match .dl's generic route: yt-dlp owns both search resolution and the
      // actual audio download. This avoids the dead /yts hosted search API.
      const source = isUrl(query) ? query : `ytsearch1:${query}`;
      const download = await ytdlpDownload(source, { mode: 'audio' });
      let playable;
      try {
        playable = await readFile(download.file);
      } finally {
        await cleanupDownload(download.dir);
      }

      const title = download.title || query;
      const artist = download.author || 'Unknown artist';
      const coverUrl = download.thumbnail || ASSET_URLS.thumbnail;
      const testId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      const root = `sandbox://workspace/nexora-playtest/${testId}`;
      const art = await buildNowPlayingArt({ title, artist, brandName: 'NEXORA MD' });

      const { audioMessage } = await prepareWAMessageMedia(
        { audio: playable, mimetype: download.mimetype || 'audio/mpeg', ptt: false },
        { upload: sock.waUploadToServer }
      );
      const { imageMessage } = await prepareWAMessageMedia(
        { image: { url: coverUrl } },
        { upload: sock.waUploadToServer }
      );
      const { imageMessage: cardMessage } = await prepareWAMessageMedia(
        { image: art.card },
        { upload: sock.waUploadToServer }
      );

      const audioResource = `${root}/${safeResourcePart(title)}.mp3`;
      const coverResource = `${root}/cover.jpg`;
      const cardResource = `${root}/card.jpg`;
      // Media only appears where the body points at a registered resource.
      const displayText =
        `\u2726 **NOW PLAYING** \u2726\n\n` +
        `**\ud83c\udfb5 ${title}**\n` +
        `\ud83c\udfa4 ${artist}\n` +
        `\u23f1 ${download.duration || 'Unknown'}\n\n` +
        `![${String(title).replace(/[\[\]()]/g, '')}](${audioResource})\n` +
        `![Cover](${coverResource})\n` +
        `![Now Playing](${cardResource})\n\n` +
        `\u2726 Played with love by **NEXORA MD** \u2726`;
      const rich = new AIRich(sock).setLegacyMediaEnvelope({ displayText });
      rich.addJarvisMedia({
        resource: audioResource,
        media: audioMessage,
        filename: `${safeResourcePart(title)}.mp3`,
        mediaType: 'audio',
        sizeBytes: playable.length,
      });
      rich.addJarvisMedia({
        resource: coverResource,
        media: imageMessage,
        filename: 'cover.jpg',
        mediaType: 'image',
      });
      rich.addJarvisMedia({
        resource: cardResource,
        media: cardMessage,
        filename: 'card.jpg',
        mediaType: 'image',
      });

      rich.addText(`✦ **NOW PLAYING** ✦\n\n**🎵 ${title}**\n🎤 ${artist}\n⏱ ${download.duration || 'Unknown'}`);
      rich.addText(`Audio: ⁨${title}⁩`);
      rich.addText('Photo: ⁨Cover⁩');
      rich.addText('Photo: ⁨Now Playing⁩');
      rich.addText('✦ Played with love by **NEXORA MD** ✦');

      await rich.send(m.from, { quoted: m });
    } catch (error) {
      console.error('[playtest]', error);
      return m.reply.error(`Playtest failed: ${error?.message || error}`);
    }
  },
};
