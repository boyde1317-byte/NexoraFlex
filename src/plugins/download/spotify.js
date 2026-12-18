import { withReactionStatus} from '../../lib/cosmetics.js';

import { spotifyDownload, isUrl, downloadMediaBuffer, whatsappAudioBuffer } from '../../lib/downloader.js';
import { DownloadProgress} from '../../lib/downloader.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Downloads a Spotify track as mp3.',
  usage: 'Usage: `{prefix}spotify <track url>`\n\nExample: `{prefix}spotify https://open.spotify.com/track/xxxxxx`',
  spotifyDownloaderTitle: 'SPOTIFY DOWNLOADER',
  fetching: 'Fetching Spotify track',
  gotItSendingAudio: 'Got it! Sending audio...',
};

export default {
  name: 'spotify',
  aliases: ['sp', 'spdl'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p   = prefix || '.';
    const url = args[0]?.trim();
    if (!url || !isUrl(url)) {
      return await m.reply.info(
        fill(TEXT.usage, { prefix: p }),
        TEXT.spotifyDownloaderTitle
      );
    }

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start(TEXT.fetching);
      try {
        const data = await spotifyDownload(url);
        await progress.done(TEXT.gotItSendingAudio);

        // spotimate.io hands out a single-use token link; handing the raw URL
        // to baileys meant the fetch happened later and could already be gone.
        // Buffer it now, and never force 'audio/mpeg' onto unknown bytes.
        const raw = await downloadMediaBuffer(data.url, { timeoutMs: 90000 });
        const playable = await whatsappAudioBuffer(raw.buffer, raw.mimetype);

        await sock.sendMessage(m.from, {
          audio:    playable.buffer,
          mimetype: playable.mimetype,
          ptt: false,
        }, { quoted: m });
      } catch (err) {
        await m.reply.error(fill(strings.common.failedAction, { action: 'Spotify download', error: err.message }));
        throw err;
      }
    });
  }
};
