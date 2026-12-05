/**
 * testreel.js — .testreel — put one house-lib reel card on the wire.
 *
 * src/lib/NIXCODE.js has had an addReels primitive with no caller, so there
 * was never a way to tell whether a reel actually plays on a device. This is
 * that knob: hand it a video URL and it builds the same card a downloader
 * would, through the house lib rather than a private copy of the class.
 *
 * Usage: .testreel <videoUrl> [thumbnailUrl] [creator] [title]
 */
import { AIRich } from '../../lib/NIXCODE.js';

export default {
  name: 'testreel',
  aliases: ['reeltest', 'testreels'],
  category: 'owner',
  description: '🧪 Render one NIXCODE reel card from a video URL.',
  permissions: { owner: true },
  cooldown: 5000,
  execute: async ({ sock, m, args }) => {
    const [videoUrl, thumbnailUrl, creator, ...titleParts] = args;

    if (!videoUrl || !/^https?:\/\//.test(videoUrl)) {
      return m.reply.error('Usage: .testreel <videoUrl> [thumbnailUrl] [creator] [title]');
    }

    const rich = new AIRich(sock)
      .setTitle('NEXORA MD')
      .addText('🎬 *REEL PRIMITIVE TEST*\n_House lib: src/lib/NIXCODE.js → addReels_')
      .addReels({
        videoUrl,
        thumbnailUrl: thumbnailUrl || '',
        profileIconUrl: thumbnailUrl || '',
        username: creator || 'nexora.dev',
        title: titleParts.join(' ') || 'Reel primitive test',
        reel_source: 'IG',
        verified: true,
      })
      .setFooter('NEXORA MD');

    await rich.send(m.from, { forwarded: true, quoted: m });
  },
};
