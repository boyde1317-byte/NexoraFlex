/**
 * playtest.js — owner-only Airich song download probe.
 *
 * Usage: .playtest <song name or YouTube URL>
 *
 * The command downloads and normalizes the track, uploads the cover through
 * Baileys, then uses the pinned fork's official richResponse builder for the
 * native text/image card. Audio is sent as a normal playable message after it.
 */
import { readFile } from 'node:fs/promises';
import { prepareWAMessageMedia } from 'baileys';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { isUrl } from '../../lib/downloader.js';
import { cleanupDownload, ytdlpDownload } from '../../lib/ytdlp.js';

export default {
  name: 'playtest',
  aliases: ['airichplaytest', 'testplay'],
  category: 'owner',
  description: 'Download a song and test the native rich-response renderer.',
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
      const { imageMessage } = await prepareWAMessageMedia(
        { image: { url: coverUrl } },
        { upload: sock.waUploadToServer }
      );
      const hostedCover = imageMessage?.url
        || (imageMessage?.directPath ? `https://mmg.whatsapp.net${imageMessage.directPath}` : coverUrl);
      const richText = [
        '✦ **NOW PLAYING** ✦',
        '',
        `**🎵 ${title}**`,
        `🎤 ${artist}`,
        `⏱ ${download.duration || 'Unknown'}`,
      ].join('\n');

      // Use Baileys' own prepareRichResponseMessage path. It supplies the
      // fork's verified submessage/unified-response pairing and bot metadata;
      // the previous hand-built AIRich mutation was accepted by relayMessage
      // but rejected by WhatsApp as an unsupported message.
      await sock.sendMessage(m.from, {
        richResponse: [
          { text: richText },
          {
            inlineImage: {
              imagePreviewUrl: hostedCover,
              imageHighResUrl: hostedCover,
              sourceUrl: '',
            },
            imageText: `${title} — ${artist}`,
          },
        ],
        text: richText,
      }, { quoted: m });

      await sock.sendMessage(m.from, {
        audio: playable,
        mimetype: download.mimetype || 'audio/mpeg',
        ptt: false,
      }, { quoted: m });
    } catch (error) {
      console.error('[playtest]', error);
      return m.reply.error(`Playtest failed: ${error?.message || error}`);
    }
  },
};
