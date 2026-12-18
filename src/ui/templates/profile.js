import { toSmallcaps } from '../../lib/smallcaps.js';
import { asciiBuilder } from '../asciiBuilder.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = { notAvailable: 'N/A' };

export const profileTemplate = (profileData) => {
  const lines = [];

  lines.push(asciiBuilder.statRow(strings.profile.name, profileData.name || strings.profile.unknownUser, '\u{1F464}'));
  lines.push(asciiBuilder.statRow(strings.profile.number, `@${profileData.number || (String(profileData.jid || '').endsWith('@lid') ? strings.profile.hidden.toLowerCase() : (profileData.jid || TEXT.notAvailable).split('@')[0])}`, '\u{1F4F1}'));
  lines.push(asciiBuilder.statRow(strings.profile.status, profileData.status || strings.profile.activeMember, '\u{1F3C5}'));
  lines.push(asciiBuilder.statRow(strings.profile.registered, profileData.registeredDate || strings.profile.today, '\u{1F4C5}'));

  lines.push('');
  if (profileData.premium) {
    lines.push(asciiBuilder.badge(strings.profile.tier, strings.profile.premium.toUpperCase()));
  } else {
    lines.push(asciiBuilder.badge(strings.profile.tier, strings.profile.standard.toUpperCase()));
  }
  if (profileData.balance !== undefined) {
    lines.push(asciiBuilder.badge(strings.profile.balance, fill(strings.profile.coins, { count: profileData.balance })));
  }
  if (profileData.level !== undefined) {
    lines.push(asciiBuilder.badge(strings.profile.level, profileData.level));
  }

  return asciiBuilder.panel(strings.profile.title, lines, { accent: '\u2706' });
};

export default profileTemplate;
