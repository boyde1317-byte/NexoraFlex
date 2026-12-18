import crypto from 'crypto';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Download Instagram media from a link.',
  enterAnInstagramUrl: 'Enter an Instagram URL!\nExample: *{prefix}{command} https://www.instagram.com/p/CXYZ123/*',
  invalidLink: 'Invalid link.',
  analyzingInstagramLink: '🔍 _Analyzing Instagram link..._',
  failed: '_Failed to extract media. Make sure the link is public._',
  foundMediaViaSending: '⏳ _Found {count} media. Sending..._',
  mediaFetch: 'media fetch {mediaResStatus}',
  corrupt: 'That media file was corrupt.',
  instagramDownloaderMediaOf: '📷 *INSTAGRAM DOWNLOADER*\nMedia {i} of {count}',
  mediaOf: 'Media {i} of {count}',
  failed2: 'Could not send media #{i}.',
  mdFollowersFooter: '© NEXORA MD | {followers} Followers',
  viewOwnerProfileSocial: '# {{social_entity_1}}View Owner Profile\x00{{/social_entity_1}} ',
  followersHttpsInstagramCom: '📷 *{fullName}* (@{cleanUser})\n{bio}\n{followers} followers\nhttps://instagram.com/{cleanUser}',
  defaultBio: '© NEXORA MD',
};

// PUT YOUR OWN itsvall API KEY HERE — the original's hardcoded key was
// removed and must never be committed. Methods 2 and 3 below are keyless.
const ITSVALL_API_KEY = 'PUT_YOUR_OWN_KEY_HERE';

const DEFAULT_PIC = 'https://files.catbox.moe/qnof82.jpg';

async function fetchJson(url, options = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(options.timeout || 15000) });
  return res.json().catch(() => null);
}

export default {
  name: 'ig2',
  aliases: ['igphoto'],
  category: 'download',
  description: TEXT.description,
  cooldown: 8000,
  execute: async ({ m, sock, args, prefix, commandName }) => {
    const cmd = commandName || 'ig2';
    const input = (args || []).join(' ').trim();
    if (!input) {
      return m.reply(fill(TEXT.enterAnInstagramUrl, { prefix: prefix, command: cmd }));
    }
    if (!input.includes('instagram.com')) return m.reply(TEXT.invalidLink);

    await m.reply(TEXT.analyzingInstagramLink);

    const targetUrl = input.trim();
    let mediaItems = [];
    let methodUsed = '';
    let usernameFound = null;

    
    if (ITSVALL_API_KEY && ITSVALL_API_KEY !== 'PUT_YOUR_OWN_KEY_HERE') {
      try {
        const data = await fetchJson(
          `https://api.itsvall.dev/api/instadownv2?url=${encodeURIComponent(targetUrl)}&apikey=${encodeURIComponent(ITSVALL_API_KEY)}`
        );
        if (data?.status === 200 && data?.result) {
          const items = data.result;
          usernameFound = data.username || data.result[0]?.username || null;
          for (const item of items) {
            const u = item.media_url || item.url;
            if (u) mediaItems.push({ url: u, isVideo: item.is_video === true || u.includes('.mp4') });
          }
          if (mediaItems.length > 0) methodUsed = 'Vall API';
        }
      } catch (_) {}
    }

    
    if (mediaItems.length === 0) {
      try {
        const postData = await fetchJson('https://www.instaloadr.com/api/fetch', {
          method: 'POST',
          timeout: 25000,
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0',
            Referer: 'https://www.instaloadr.com/',
            Origin: 'https://www.instaloadr.com',
          },
          body: JSON.stringify({ url: targetUrl, media_type: 'post' }),
        });
        if (postData && Array.isArray(postData.items)) {
          usernameFound = postData.username || postData.owner || postData.items[0]?.username || null;
          for (const it of postData.items) {
            if (it.download_url) {
              mediaItems.push({ url: it.download_url, isVideo: it.media_type === 'video' || it.download_url.includes('.mp4') });
            }
          }
          if (mediaItems.length > 0) methodUsed = 'Instaloadr';
        }
      } catch (_) {}
    }

    
    if (mediaItems.length === 0) {
      try {
        const data = await fetchJson(
          `https://api.siputzx.my.id/api/d/igdl?url=${encodeURIComponent(targetUrl)}`
        );
        if (data?.status && data?.data) {
          usernameFound = data.username || data.data[0]?.username || null;
          mediaItems = data.data.map((x) => ({ url: x.url, isVideo: x.url.includes('.mp4') }));
          if (mediaItems.length > 0) methodUsed = 'Siputzx';
        }
      } catch (_) {}
    }

    
    if (!usernameFound) {
      const match = targetUrl.match(/instagram\.com\/([a-zA-Z0-9._]+)(?:\/p\/|\/reel\/|\/)/);
      if (match && !['p', 'reel', 'stories'].includes(match[1])) usernameFound = match[1];
    }

    if (mediaItems.length === 0) {
      return m.reply(TEXT.failed);
    }

    await m.reply(fill(TEXT.foundMediaViaSending, { count: mediaItems.length }));

    for (let i = 0; i < mediaItems.length; i++) {
      try {
        const item = mediaItems[i];
        const mediaRes = await fetch(item.url, {
          headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.instagram.com/' },
          signal: AbortSignal.timeout(60000),
        });
        if (!mediaRes.ok) throw new Error(fill(TEXT.mediaFetch, { mediaResStatus: mediaRes.status }));
        const buffer = Buffer.from(await mediaRes.arrayBuffer());
        const contentType = mediaRes.headers.get('content-type') || '';
        const isVideo = item.isVideo || contentType.includes('video');
        if (contentType.includes('text/html') || (isVideo && buffer.length < 50000)) throw new Error(TEXT.corrupt);
        const caption = i === 0 ? fill(TEXT.instagramDownloaderMediaOf, { i: i + 1, count: mediaItems.length }) : fill(TEXT.mediaOf, { i: i + 1, count: mediaItems.length });
        if (isVideo) {
          await sock.sendMessage(m.from, { video: buffer, mimetype: 'video/mp4', caption }, { quoted: m });
        } else {
          await sock.sendMessage(m.from, { image: buffer, caption }, { quoted: m });
        }
        await new Promise((r) => setTimeout(r, 1500));
      } catch (e) {
        console.error('[ig2] media failed:', e?.message);
        await m.reply(fill(TEXT.failed2, { i: i + 1 }));
      }
    }

    
    if (usernameFound) {
      try {
        const cleanUser = usernameFound.replace(/^@/, '').replace(/\/.*$/, '');
        let profilePic = DEFAULT_PIC;
        let fullName = cleanUser;
        let bio = TEXT.defaultBio;
        let followers = '-';

        try {
          const json = await fetchJson(
            `https://www.instagram.com/api/v1/users/web_profile_info/?username=${cleanUser}`,
            { headers: { 'X-IG-App-ID': '936619743392459', 'User-Agent': 'Mozilla/5.0' } }
          );
          const user = json?.data?.user;
          if (user) {
            profilePic = user.hd_profile_pic_url_info?.url || user.profile_pic_url_hd || profilePic;
            fullName = user.full_name || cleanUser;
            bio = user.biography?.substring(0, 40) || bio;
            followers = user.follower_count || user.edge_followed_by?.count || '-';
          }
        } catch (_) {}

        const FOOTER = fill(TEXT.mdFollowersFooter, { followers: followers });
        const richMsg = {
          messageType: 1,
          submessages: [],
          unifiedResponse: {
            data: Buffer.from(JSON.stringify({
              sections: [
                {
                  view_model: {
                    primitives: [{
                      title: fullName,
                      subtitle: `@${cleanUser} • ${bio}`,
                      secondary_subtitle: FOOTER,
                      image: { url: profilePic, mime_type: 'image/jpeg' },
                      entity_id: '123456',
                      entity_url: 'https://instagram.com/' + cleanUser,
                      entity_type: 'WEBSITE',
                      action_type: 'OPEN_URL',
                      is_verified: true,
                      __typename: 'GenAICompactEntityPrimitive',
                    }],
                    __typename: 'GenAIActionRowLayoutViewModel',
                  },
                },
                {
                  view_model: {
                    primitives: [{ type: 'HORIZONTAL_LINE', __typename: 'GenAIDividerPrimitive' }],
                    __typename: 'GenAIVStackLayoutViewModel',
                  },
                },
                {
                  view_model: {
                    primitives: [
                      { __typename: 'GenAISpacerPrimitive' },
                      {
                        text: TEXT.viewOwnerProfileSocial,
                        inline_entities: [{
                          key: 'social_entity_1',
                          metadata: {
                            __typename: 'GenAISocialEntityItem',
                            entity_id: cleanUser,
                            entity_name: cleanUser,
                            entity_full_name: fullName,
                            entity_picture_url: profilePic,
                            entity_url: 'https://www.instagram.com/' + cleanUser,
                            entity_type: 'IG_PROFILE',
                            is_verified: true,
                          },
                        }],
                        __typename: 'GenAIMarkdownTextUXPrimitive',
                      },
                      { __typename: 'GenAISpacerPrimitive' },
                    ],
                    __typename: 'GenAIActionRowLayoutViewModel',
                  },
                },
              ],
            })).toString('base64'),
          },
          contextInfo: { isForwarded: true, forwardOrigin: 4 },
        };

        try {
          await sock.relayMessage(m.from, {
            messageContextInfo: {
              deviceListMetadata: {},
              deviceListMetadataVersion: 2,
              messageSecret: crypto.randomBytes(32),
              botMetadata: { messageDisclaimerText: '', botResponseId: crypto.randomUUID() },
            },
            botForwardedMessage: { message: { richResponseMessage: richMsg } },
          }, {});
        } catch (e) {
          console.warn('[ig2] profile card relay failed:', e?.message);
          await m.reply(fill(TEXT.followersHttpsInstagramCom, { fullName: fullName, cleanUser: cleanUser, bio: bio, followers: followers }));
        }
      } catch (e) {
        console.log('[ig2] failed to send profile card:', e.message);
      }
    }
  },
};
