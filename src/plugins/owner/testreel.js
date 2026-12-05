/**
 * testreel.js — .testreel — put one house-lib reel card on the wire.
 *
 * src/lib/NIXCODE.js has had an addReels primitive with no caller, so there
 * was never a way to tell whether a reel actually plays on a device. This is
 * that knob: hand it a video URL *or a share link* and it builds the same card
 * a downloader would, through the house lib rather than a private copy of the
 * class.
 *
 * A page link (instagram.com/reel/..., vm.tiktok.com/...) is resolved to the
 * direct media URL and thumbnail first. Handing the card a page URL is what
 * produced the dead white tile with an x: the primitive rehosted the HTML
 * document as if it were an mp4.
 *
 * Usage: .testreel <videoUrl|shareLink> [thumbnailUrl] [creator] [title]
 */
import { AIRich } from '../../lib/NIXCODE.js';
import { resolveReelSource } from '../../lib/reelSource.js';

const DIRECT_VIDEO = /\.(mp4|m4v|mov|webm)(?:$|[?#])/i;

export default {
  name: 'testreel',
  aliases: ['reeltest', 'testreels'],
  category: 'owner',
  description: '🧪 Render one NIXCODE reel card from a video URL or share link.',
  permissions: { owner: true },
  cooldown: 5000,
  execute: async ({ sock, m, args }) => {
    const [input, thumbnailArg, creatorArg, ...titleParts] = args;

    if (!input || !/^https?:\/\//.test(input)) {
      return m.reply.error('Usage: .testreel <videoUrl|shareLink> [thumbnailUrl] [creator] [title]');
    }

    let source;
    if (DIRECT_VIDEO.test(input)) {
      source = { videoUrl: input, thumbnailUrl: '', creator: '', title: '', source: 'WEB' };
    } else {
      try {
        source = await resolveReelSource(input);
      } catch (err) {
        return m.reply.error(`Could not get a playable video out of that link: ${err.message}`);
      }
    }

    const rich = new AIRich(sock)
      .setTitle('NEXORA MD')
      .addText('🎬 *REEL PRIMITIVE TEST*\n_House lib: src/lib/NIXCODE.js → addReels_')
      .addReels({
        videoUrl: source.videoUrl || '',
        videoBuffer: source.videoBuffer || null,
        videoMime: source.videoMime || '',
        thumbnailUrl: thumbnailArg || source.thumbnailUrl || '',
        profileIconUrl: thumbnailArg || source.thumbnailUrl || '',
        username: creatorArg || source.creator || 'nexora.dev',
        title: titleParts.join(' ') || source.title || 'Reel primitive test',
        reel_source: source.source || 'IG',
        verified: true,
      })
      .setFooter('NEXORA MD');

    await rich.send(m.from, { forwarded: true, quoted: m });
  },
};
