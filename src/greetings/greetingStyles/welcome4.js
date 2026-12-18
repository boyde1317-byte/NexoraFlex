import { greetingBuilder } from '../greetingBuilder.js';
import { greetingConfig } from '../greetingConfig.js';

// Style 4 (minimal): one text line with a plain @mention, no banner.
export const welcome4 = {
  id: 4,
  name: 'Minimal',

  async render({ userJid, variables, isWelcome }) {
    const textTemplate = isWelcome
      ? greetingConfig.getWelcomeText()
      : greetingConfig.getGoodbyeText();
    const caption = greetingBuilder.buildText(textTemplate, variables);

    return {
      text: caption,
      mentions: [userJid],
    };
  },
};

export default welcome4;
