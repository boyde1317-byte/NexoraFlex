import { channelPrivilegeBlock } from '../lib/channelPromo.js';
import { config } from '../../config/index.js';
import brand from '../../config/brand.js';
import { fill } from '../../config/strings.js';

// Edit text here
const TEXT = { theGroup: 'the group' };

export const greetingBuilder = {
  // {user} is the @mention label; the mentions array travels separately
  // in the payload and must stay paired with this text.
  buildText(template, variables) {
    if (!template) return '';
    const now = new Date();
    return fill(template, {
      user: variables.userMention || `@${variables.userNumber}`,
      group: variables.groupName || TEXT.theGroup,
      memberCount: variables.memberCount || '1',
      date: now.toLocaleDateString(),
      time: now.toLocaleTimeString(),
      botName: config.botName || brand.name,
      channel: channelPrivilegeBlock(variables.prefix || config.prefix?.[0] || '.'),
    });
  }
};

export default greetingBuilder;
