import { greetingConfig } from '../../greetings/greetingConfig.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Set custom text for goodbye notifications. Supports placeholders.",
  placeholders: `*Placeholders:*
`,
  userMentionsUser: "• `{user}` - Mentions the user\n",
  groupName: "• `{group}` - Group name\n",
  memberCountMemberCount: "• `{memberCount}` - Member count\n",
  dateCurrentDate: "• `{date}` - Current date\n",
  timeCurrentTime: "• `{time}` - Current time\n",
  botNameBot: "• `{botName}` - Name of the bot\n\n",
  currentTextCurrent: `_Current text:_
{current}`,
  goodbyeTextSettings: "GOODBYE TEXT SETTINGS",
  successfullyConfiguredGoodbyeText: `Successfully configured goodbye text layout!

_New layout:_
{text}`,
};

export default {
  name: 'setgoodbyetext',
  aliases: ['setgbtext', 'gbtext'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const text = args.join(' ');
    if (!text) {
      const current = greetingConfig.getGoodbyeText();
      let info = TEXT.placeholders;
      info += TEXT.userMentionsUser;
      info += TEXT.groupName;
      info += TEXT.memberCountMemberCount;
      info += TEXT.dateCurrentDate;
      info += TEXT.timeCurrentTime;
      info += TEXT.botNameBot;
      info += fill(TEXT.currentTextCurrent, { current: current });
      return await m.reply.info(info, TEXT.goodbyeTextSettings);
    }

    greetingConfig.setGoodbyeText(text);
    await m.reply.success(fill(TEXT.successfullyConfiguredGoodbyeText, { text: text }));
  }
};
