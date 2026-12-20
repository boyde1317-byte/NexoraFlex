import { channelPrivilegeBlock } from '../lib/brand.js';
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
    const mention = variables.userMention || `@${variables.userNumber}`;
    let text = fill(template.replace(/@user\b/g, '{user}'), {
      user: mention,
      group: variables.groupName || TEXT.theGroup,
      memberCount: variables.memberCount || '1',
      date: now.toLocaleDateString(),
      time: now.toLocaleTimeString(),
      botName: config.botName || brand.name,
      channel: channelPrivilegeBlock(variables.prefix || config.prefix?.[0] || '.'),
    });
    // Saved templates sometimes carry the mention twice (@user + {user}).
    const esc = mention.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(`${esc}(\\s*,\\s*|\\s+)${esc}`, 'g'), mention);
    return text;
  }
};

export default greetingBuilder;
