import crypto from 'crypto';
import { hoistAfterRelay, rehostRichCardMedia } from '../../lib/richMediaHoist.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Look up an Instagram profile.',
  howToUseUsername: '📌 *How to use:*\n\n{prefix}{command} <username>\n\nExample:\n{prefix}{command} go24.q',
  mdFollowersFooter: '© NEXORA MD | {followers} Followers',
  viewProfileSocialEntity: '# {{social_entity_1}}View Profile\x00{{/social_entity_1}} ',
  followersHttpsInstagramCom: '📷 *{fullName}* (@{cleanUser})\n{bio}\n{followers} followers\nhttps://instagram.com/{cleanUser}',
  defaultName: 'NEXORA MD',
  defaultBio: '© NEXORA MD',
};

const DEFAULT_PIC = 'https://files.catbox.moe/qnof82.jpg';

export default {
  name: 'sig',
  aliases: ['iglookup', 'lookupig'],
  category: 'download',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix, commandName }) => {
    const cmd = commandName || 'sig';
    const username = (args || [])[0];
    if (!username) {
      return m.reply(fill(TEXT.howToUseUsername, { prefix: prefix, command: cmd }));
    }

    const cleanUser = username
      .replace(/^@/, '')
      .replace(/https?:\/\/(www\.)?instagram\.com\//, '')
      .replace(/\/.*$/, '');

    let profilePic = DEFAULT_PIC;
    let fullName = TEXT.defaultName;
    let bio = TEXT.defaultBio;
    let followers = '-';

    try {
      const res = await fetch(
        `https://www.instagram.com/api/v1/users/web_profile_info/?username=${cleanUser}`,
        {
          headers: {
            'X-IG-App-ID': '936619743392459',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
          signal: AbortSignal.timeout(15000),
        }
      );
      const json = await res.json().catch(() => null);
      const user = json?.data?.user;
      if (user) {
        profilePic = user.hd_profile_pic_url_info?.url || user.profile_pic_url_hd || profilePic;
        fullName = user.full_name || cleanUser;
        bio = user.biography || bio;
        followers = user.edge_followed_by?.count || user.follower_count || '-';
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
                  subtitle: `@${cleanUser} • ${bio.substring(0, 40)}`,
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
                    text: TEXT.viewProfileSocialEntity,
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
      const content = {
        messageContextInfo: {
          deviceListMetadata: {},
          deviceListMetadataVersion: 2,
          messageSecret: crypto.randomBytes(32),
          botMetadata: { messageDisclaimerText: '', botResponseId: crypto.randomUUID() },
        },
        botForwardedMessage: { message: { richResponseMessage: richMsg } },
      };
      await rehostRichCardMedia(sock, content);
      await sock.relayMessage(m.from, content, {});
      try { hoistAfterRelay(sock, m.from, content); } catch (_) { /* best effort */ }
    } catch (e) {
      console.warn('[sig] profile card relay failed, plain fallback:', e?.message);
      await m.reply(fill(TEXT.followersHttpsInstagramCom, { fullName: fullName, cleanUser: cleanUser, bio: bio, followers: followers }));
    }
  },
};
