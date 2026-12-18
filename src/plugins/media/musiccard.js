import { downloadMediaMessage } from 'baileys';
import { renderMusicCard } from '../../lib/cardEngine.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Turns a photo into a now-playing music card.',
  untitledTrackTitle: 'Untitled Track',
  unknownArtist: 'Unknown Artist',
  renderingCard: 'Rendering card',
  musiccardTitleArtist: '🎵 *{briefTitle}* — _{artist}_\n{note}_{prefix}musiccard <Title>|<Artist>_',
  couldNotRenderThe: 'Could not render the music card: {error}',
  noImageAttached: '_(no image attached — used the gradient cover; reply to a photo for the real thing)_\n',
};

function parseBrief(text) {
  const raw = (text || '').trim();
  if (!raw) return { title: TEXT.untitledTrackTitle, artist: TEXT.unknownArtist };
  const [title, artist] = raw.split('|').map(s => s.trim());
  return { title: title || TEXT.untitledTrackTitle, artist: artist || TEXT.unknownArtist };
}

export default {
  name: 'musiccard',
  aliases: ['mcard', 'nowplaying'],
  category: 'media',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix, rawMessage }) => {
    const p = prefix || '.';
    const brief = parseBrief(args.join(' '));

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start(TEXT.renderingCard);
      try {
        let coverBuffer = null;
        const isImage = m.msg?.mimetype?.includes('image') || m.quoted?.mimetype?.includes('image');
        if (isImage) {
          const targetMessage = m.quoted
            ? rawMessage.message.extendedTextMessage.contextInfo.quotedMessage
            : rawMessage.message;
          coverBuffer = await downloadMediaMessage(
            { key: m.quoted ? m.msg.contextInfo.stanzaId : m.key, message: targetMessage },
            'buffer',
            {},
            { logger: console, reuploadRequest: sock.updateMediaMessage },
          );
        }

        const card = await renderMusicCard({
          title: brief.title,
          artist: brief.artist,
          coverBuffer,
          requesterName: m.pushName || undefined,
        });

        await progress.done();
        await sock.sendMessage(m.from, {
          image: card,
          caption:
            fill(TEXT.musiccardTitleArtist, { briefTitle: brief.title, artist: brief.artist, note: (isImage ? '' : TEXT.noImageAttached), prefix: p }),
        }, { quoted: m });
      } catch (err) {
        await m.reply.error(fill(TEXT.couldNotRenderThe, { error: err.message }));
        throw err;
      }
    });
  },
};
