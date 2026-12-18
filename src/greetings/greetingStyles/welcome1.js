import { greetingBuilder } from '../greetingBuilder.js';
import { greetingConfig } from '../greetingConfig.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  welcomeBody: 'Welcome {number} to {group}!',
  goodbyeBody: 'Goodbye from {group}',
};

export const welcome1 = {
  id: 1,
  name: 'Image Greeting',

  async render({ sock, jid, userJid, variables, isWelcome }) {
    const textTemplate = isWelcome ? greetingConfig.getWelcomeText() : greetingConfig.getGoodbyeText();
    const caption = greetingBuilder.buildText(textTemplate, variables);

    const imageUrl = isWelcome ? greetingConfig.getWelcomeImage() : greetingConfig.getGoodbyeImage();

    const contextInfo = {
      mentionedJid: [userJid],
      externalAdReply: {
        title: isWelcome ? strings.greetings.newMemberJoined : strings.greetings.memberLeft,
        body: fill(isWelcome ? TEXT.welcomeBody : TEXT.goodbyeBody, { number: variables.userNumber, group: variables.groupName }),
        mediaType: 1,
        renderLargerThumbnail: false,
        originalImageUrl: imageUrl,
        sourceUrl: 'https://github.com/boyde1317-byte'
      }
    };

    if (variables.profilePicUrl) {
      contextInfo.externalAdReply.thumbnailUrl = variables.profilePicUrl;
    } else {
      contextInfo.externalAdReply.thumbnailUrl = imageUrl;
    }

    const payload = {
      image: { url: imageUrl },
      caption: caption,
      mentions: [userJid],
      contextInfo
    };

    return payload;
  }
};

export default welcome1;
