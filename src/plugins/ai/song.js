import { aiTextGenerator } from '../../assets/aiTextGenerator.js';
import { withReactionStatus } from '../../lib/cosmetics.js';
import { mixedCard } from '../../lib/interactiveKit.js';
import { sendAIRichReply } from '../../lib/aiRichReply.js';
import { DownloadProgress } from '../../lib/downloader.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "AI writes an original song from your brief. Usage: .song <theme/genre/mood>",
  usagePrefixSongWhat: "Usage: `{prefix}song <what the song is about>`\n\nExamples:\n`{prefix}song a heartbreak afrobeats tune about Lagos nights`\n`{prefix}song an anthem for the Black Stars`\n`{prefix}song a happy highlife song about my mother's cooking`",
  titleNexoraSongwriter: "NEXORA • Songwriter",
  failedWriteSongError: "Failed to write the song: {error}",
  markdownYourSongBriefSong: "## 🎵 YOUR SONG\n*{brief}*\n\n{song}\n\n_The stage is yours — tap a button below._",
  nexoraSongwriterBriefSong: "🎵 *NEXORA SONGWRITER*\n*{brief}*\n\n{song}\n\n_Like it? Or want another take?_",
  labelCopySong: "📋 Copy Song",
  labelAnotherVersion: "🔁 Another Version",
  labelSameMood: "🎙️ Same Mood",
  labelAskAi: "🤖 Ask AI",
};

export default {
  name: 'song',
  aliases: ['songwriter', 'writeme'],
  category: 'ai',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix }) => {
    const p = prefix || '.';
    if (!aiTextGenerator.isEnabled()) {
      return await m.reply.error(strings.common.notConfigured);
    }

    const brief = args.join(' ').trim();
    if (!brief) {
      return await m.reply.info(
        fill(TEXT.usagePrefixSongWhat, { prefix: (p) }),
        TEXT.titleNexoraSongwriter);
    }

    await withReactionStatus(m, async () => {
      const progress = new DownloadProgress(sock, m.from, m);
      await progress.start('Writing your song');
      try {
        const song = await aiTextGenerator.writeSong(brief);
        await progress.done();

        const richSent = await sendAIRichReply(sock, m.from, m, {
          markdown: fill(TEXT.markdownYourSongBriefSong, { brief: (brief.toUpperCase()), song }),
          tips:    [TEXT.titleNexoraSongwriter],
          suggest: [`${p}song ${brief}`, `${p}song another version of: ${brief}, different vibe`],
          footer:  TEXT.titleNexoraSongwriter,
        });
        if (richSent) return;

        await mixedCard(sock, m.from, {
          text: fill(TEXT.nexoraSongwriterBriefSong, { brief, song }),
          footer: TEXT.titleNexoraSongwriter,
        }, [
          { kind: 'copy',   label: TEXT.labelCopySong,        value: song },
          { kind: 'action', label: TEXT.labelAnotherVersion,  cmd: `${p}song another version of: ${brief}, different vibe` },
          { kind: 'action', label: TEXT.labelSameMood,        cmd: `${p}song ${brief}` },
          { kind: 'action', label: TEXT.labelAskAi,           cmd: `${p}ai Suggest chords and a melody style for this song: ${brief}` },
        ], { quoted: m });
      } catch (err) {
        await m.reply.error(fill(TEXT.failedWriteSongError, { error: (err.message) }));
        throw err;
      }
    });
  },
};
