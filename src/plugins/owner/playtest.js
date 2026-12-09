/**
 * playtest.js — owner-only client-compatible song rendering probe.
 *
 * Usage: .playtest <song name or YouTube URL>
 *
 * The command downloads and normalizes the track, then sends a normal WhatsApp
 * image card followed by playable audio. This deliberately avoids the
 * server-side AI rich-response envelope, which older WhatsApp clients display
 * as an unsupported message even when the relay succeeds.
 */
import { readFile } from 'node:fs/promises';
import { isUrl } from '../../lib/downloader.js';
import { buildNowPlayingArt } from '../../lib/nowPlayingArt.js';
import { cleanupDownload, ytdlpDownload } from '../../lib/ytdlp.js';
import brand from '../../../config/brand.js';

export default {
  name: 'playtest',
  aliases: ['airichplaytest', 'testplay'],
  category: 'owner',
  description: 'Download a song and test the client-compatible media card.',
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
      const art = await buildNowPlayingArt({
        title,
        artist,
        brandName: brand.name,
      }).catch(() => null);

      const caption = [
        '✦ NOW PLAYING ✦',
        '',
        `🎵 ${title}`,
        `🎤 ${artist}`,
        `⏱ ${download.duration || 'Unknown'}`,
        '',
        `— ${brand.name}`,
      ].join('\n');

      if (art?.card?.length) {
        await sock.sendMessage(m.from, {
          image: art.card,
          caption,
        }, { quoted: m });
      } else {
        await m.reply(caption);
      }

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
