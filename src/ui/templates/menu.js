import brand from '../../../config/brand.js';
import owner from '../../../config/owner.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { channelPrivilegeLine } from '../../lib/channelPromo.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  assistant: 'Assistant',
  stillUp: 'Still up?',
  there: 'there',
  profile: 'Profile',
  username: 'Username',
  system: 'System',
  legend: 'Legend',
  legendOwner: 'owner only',
  legendPremium: 'premium only',
  legendVip: 'vip only',
  legendLimit: 'needs limit',
  legendAdmin: 'admin only',
};

// Text menu: command names only, one per line, divider-framed categories.
// Labels are plain source styled at render time (small caps / bold sans);
// only the brand name renders styled, a custom bot name stays plain.

const DIVIDER = '━━━━━━━━⊱⋆⊰━━━━━━━━';
const BLOCK_TOP = (name) => `┌-------○ 「 ୨ৎ ${name} 」`;
const BLOCK_BOTTOM = '└-------○';

// Mathematical bold-sans map for category headers.
const BOLD_SANS = {
  A: '𝗔', B: '𝗕', C: '𝗖', D: '𝗗', E: '𝗘', F: '𝗙', G: '𝗚', H: '𝗛', I: '𝗜',
  J: '𝗝', K: '𝗞', L: '𝗟', M: '𝗠', N: '𝗡', O: '𝗢', P: '𝗣', Q: '𝗤', R: '𝗥',
  S: '𝗦', T: '𝗧', U: '𝗨', V: '𝗩', W: '𝗪', X: '𝗫', Y: '𝗬', Z: '𝗭',
  0: '𝟬', 1: '𝟭', 2: '𝟮', 3: '𝟯', 4: '𝟰', 5: '𝟱', 6: '𝟲', 7: '𝟳', 8: '𝟴', 9: '𝟵',
};
const boldSans = (text) =>
  String(text).toUpperCase().split('').map((ch) => BOLD_SANS[ch] || ch).join('');

const BADGES = [
  ['owner', 'Ⓞ'],
  ['premium', 'ⓟ'],
  ['vip', 'Ⓥ'],
  ['limit', 'Ⓛ'],
  ['admin', 'Ⓐ'],
];

const badgeFor = (cmd) => {
  const perms = cmd.permissions || {};
  const marks = BADGES
    .filter(([key]) => perms[key] === true)
    .map(([, mark]) => mark);
  return marks.length ? ` ${marks.join(' ')}` : '';
};

const greetingFor = (hour) => {
  if (hour < 5) return `${TEXT.stillUp} 🌙`;
  if (hour < 12) return `${strings.menu.greetingMorning} 🌅`;
  if (hour < 17) return `${strings.menu.greetingAfternoon} ☀️`;
  if (hour < 21) return `${strings.menu.greetingEvening} 🌃`;
  return `${strings.menu.greetingNight} 🌙`;
};

export const menuTemplate = (menuData) => {
  const displayName = (name) => (name === brand.name && brand.display?.name ? brand.display.name : name);
  const now = new Date();
  const ownerName = menuData.ownerName || owner.ownerName;
  const runtime = menuData.runtime || menuData.uptime || '0s';

  const lines = [];
  const prefix = menuData.prefix || '.';

  lines.push(DIVIDER);
  lines.push(`  ${displayName(menuData.botName || brand.name)} ${toSmallcaps(TEXT.assistant)} - ${now.getFullYear()}`);
  lines.push(DIVIDER);

  const who = menuData.pushName || menuData.userName || TEXT.there;
  const role = menuData.role || strings.menu.roleMember;
  lines.push(`${toSmallcaps(fill(strings.menu.hiUser, { name: who }))} | *${role}* !!, ${greetingFor(now.getHours())}`);
  lines.push(`${toSmallcaps(strings.menu.howCanHelp)} 🍃`);
  lines.push('');

  lines.push(`   \`${toSmallcaps(TEXT.profile)}\``);
  lines.push(`     ▸ ${toSmallcaps(TEXT.username)}   : \`${who}\``);
  lines.push(`     ▸ ${toSmallcaps(strings.menu.status)}     : 💎 \`${role}\``);
  lines.push(`     ▸ ${toSmallcaps(strings.menu.prefix)}     : \`${prefix}\``);
  lines.push('');

  lines.push(`   \`${toSmallcaps(TEXT.system)}\``);
  lines.push(`     ▸ ${toSmallcaps(strings.menu.botName)}   : \`${displayName(menuData.botName || brand.name)}\``);
  lines.push(`     ▸ ${toSmallcaps(strings.menu.owner)}      : \`${ownerName}\``);
  lines.push(`     ▸ ${toSmallcaps(strings.menu.version)}    : \`v${brand.version}\``);
  lines.push(`     ▸ ${toSmallcaps(strings.menu.commands)}   : \`${menuData.totalCommands || 0}\``);
  lines.push(`     ▸ ${toSmallcaps(strings.menu.uptime)}     : \`${runtime}\``);
  lines.push('');

  lines.push(`┌-------○ 「 🤖 ${boldSans(TEXT.legend)} 」`);
  lines.push(`| Ⓞ = ${toSmallcaps(TEXT.legendOwner)}`);
  lines.push(`| ⓟ = ${toSmallcaps(TEXT.legendPremium)}`);
  lines.push(`| Ⓥ = ${toSmallcaps(TEXT.legendVip)}`);
  lines.push(`| Ⓛ = ${toSmallcaps(TEXT.legendLimit)}`);
  lines.push(`| Ⓐ = ${toSmallcaps(TEXT.legendAdmin)}`);
  lines.push(BLOCK_BOTTOM);
  lines.push('');

  const sortedCategories = Object.keys(menuData.categories).sort();
  for (const cat of sortedCategories) {
    const cmds = menuData.categories[cat] || [];
    if (!cmds.length) continue;

    lines.push(BLOCK_TOP(boldSans(cat)));
    for (const cmd of cmds) {
      lines.push(`| \`${prefix}${cmd.name}\`${badgeFor(cmd)}`);
    }
    lines.push(BLOCK_BOTTOM);
    lines.push('');
  }

  lines.push(DIVIDER);
  lines.push(`| ${channelPrivilegeLine(prefix)}`);
  lines.push(`| ${toSmallcaps(fill(strings.menu.poweredBy, { creator: brand.creator }))}`);
  lines.push(DIVIDER);
  lines.push(`> ${toSmallcaps(strings.menu.enjoyFeatures)}`);

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd();
};

export default menuTemplate;
