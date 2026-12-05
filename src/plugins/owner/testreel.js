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
 * The card itself carries a URL, never media: the receiving client fetches and
 * decodes that URL on its own, and plenty of clients never do (WhatsApp Desktop,
 * older Android, anything that already cached a failure for that URL). So the
 * sender of the command can stare at an empty tile while everyone else watches
 * the reel. `cardonly` keeps this card-only for primitive testing; without it a
 * real video message follows the card, which every client plays.
 *
 * Usage: .testreel <videoUrl|shareLink> [thumbnailUrl] [creator] [title] [cardonly]
 */
import { AIRich } from '../../lib/NIXCODE.js';
import { resolveReelSource } from '../../lib/reelSource.js';

const DIRECT_VIDEO = /\.(mp4|m4v|mov|webm)(?:$|[?#])/i;

const CAPTION =
  '🎬 *Reel copy*\n_The same bytes the card points at, sent as real media so it plays even when a client never fetches the card URL._';

/**
 * Bytes for the guaranteed copy: the resolver's buffer when an extractor handed
 * one back, otherwise one fetch of the resolved URL. Never sends non-video.
 */
const fetchVideoBytes = async (source, timeoutMs = 120000) => {
  if (Buffer.isBuffer(source.videoBuffer) && source.videoBuffer.length) {
    return { buffer: source.videoBuffer, mimetype: source.videoMime || 'video/mp4' };
  }
  if (!source.videoUrl || !/^https?:\/\//.test(source.videoUrl)) return null;
  const res = await fetch(source.videoUrl, {
    signal: AbortSignal.timeout(Math.max(2000, Math.min(120000, timeoutMs))),
    redirect: 'follow',
  });
  if (!res.ok) throw new Error('fetch ' + res.status);
  const buffer = Buffer.from(await res.arrayBuffer());
  if (!buffer.length) throw new Error('empty body');
  const mimetype = AIRich.sniffVideoMime(buffer, res.headers.get('content-type'));
  if (!mimetype) throw new Error('that URL did not answer with video bytes');
  return { buffer, mimetype };
};

export default {
  name: 'testreel',
  aliases: ['reeltest', 'testreels'],
  category: 'owner',
  description: '🧪 Render one NIXCODE reel card from a video URL or share link.',
  permissions: { owner: true },
  cooldown: 5000,
  execute: async ({ sock, m, args }) => {
    const startedAt = Date.now();
    // One budget for the whole command: resolve, rehost, then the copy. Without
    // it each hop spent its own full timeout and the reply could take minutes.
    const BUDGET_MS = Number(process.env.REEL_COMMAND_BUDGET_MS) || 90000;
    const left = () => Math.max(2000, BUDGET_MS - (Date.now() - startedAt));
    const cardOnly = args.some((a) => /^-{0,2}cardonly$/i.test(a));
    const [input, thumbnailArg, creatorArg, ...titleParts] = args.filter((a) => !/^-{0,2}cardonly$/i.test(a));

    if (!input || !/^https?:\/\//.test(input)) {
      return m.reply.error('Usage: .testreel <videoUrl|shareLink> [thumbnailUrl] [creator] [title]');
    }

    let source;
    if (DIRECT_VIDEO.test(input)) {
      source = { videoUrl: input, thumbnailUrl: '', creator: '', title: '', source: 'WEB' };
    } else {
      try {
        source = await resolveReelSource(input, { budgetMs: left() });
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

    if (cardOnly) return;

    // The card is a promise the client may not keep. This is the copy that
    // actually arrives, and the only thing that proves the pipeline end to end
    // on a device whose fetcher ignores card URLs.
    try {
      const media = await fetchVideoBytes(source, left());
      if (!media) throw new Error('nothing to attach');
      await sock.sendMessage(
        m.from,
        { video: media.buffer, mimetype: media.mimetype, caption: CAPTION },
        { quoted: m }
      );
    } catch (err) {
      const secs = Math.round((Date.now() - startedAt) / 1000);
      await m.reply(`Card sent (${secs}s), but the guaranteed copy failed too: ${err.message}`);
    }
  },
};
