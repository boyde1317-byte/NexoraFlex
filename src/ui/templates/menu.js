import brand from '../../../config/brand.js';
import owner from '../../../config/owner.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { channelPrivilegeLine } from '../../lib/channelPromo.js';

/**
 * Menu template builder.
 *
 * Layout rule (2026-12-13, owner-directed): the divider look. Command
 * NAMES only, ONE COMMAND PER LINE, each category framed by a divider
 * block — `┌-------○ 「 ୨ৎ NAME 」` … `└-------○` — with the banner
 * wrapped in `━━━━━━━━⊱⋆⊰━━━━━━━━` rules. Detailed help lives in
 * `.help <command>`; the menu is a directory, not documentation.
 *
 * Structure, top to bottom: banner rule, bot name + year, banner rule,
 * greeting, PROFILE block, SYSTEM block, badge legend, one framed block
 * per category, closing rule and sign-off. Labels render in small caps,
 * category names in bold sans, the brand name via `brand.display` (a
 * custom bot name stays plain).
 */

const DIVIDER = '━━━━━━━━⊱⋆⊰━━━━━━━━';
const BLOCK_TOP = (name) => `┌-------○ 「 ୨ৎ ${name} 」`;
const BLOCK_BOTTOM = '└-------○';

// A-Z and 0-9 in Mathematical Sans-Serif Bold — the header style the
// reference menus use. Anything else falls through untouched.
const BOLD_SANS = {
  A: '𝗔', B: '𝗕', C: '𝗖', D: '𝗗', E: '𝗘', F: '𝗙', G: '𝗚', H: '𝗛', I: '𝗜',
  J: '𝗝', K: '𝗞', L: '𝗟', M: '𝗠', N: '𝗡', O: '𝗢', P: '𝗣', Q: '𝗤', R: '𝗥',
  S: '𝗦', T: '𝗧', U: '𝗨', V: '𝗩', W: '𝗪', X: '𝗫', Y: '𝗬', Z: '𝗭',
  0: '𝟬', 1: '𝟭', 2: '𝟮', 3: '𝟯', 4: '𝟰', 5: '𝟱', 6: '𝟲', 7: '𝟳', 8: '𝟴', 9: '𝟵',
};
const boldSans = (text) =>
  String(text).toUpperCase().split('').map((ch) => BOLD_SANS[ch] || ch).join('');

// Badge letters, same meaning as the reference legend.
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
  if (hour < 5) return 'Still up? 🌙';
  if (hour < 12) return 'Good Morning 🌅';
  if (hour < 17) return 'Good Afternoon ☀️';
  if (hour < 21) return 'Good Evening 🌃';
  return 'Good Night 🌙';
};

export const menuTemplate = (menuData) => {
  // Only the brand name renders styled — a custom bot name stays plain.
  const displayName = (name) => (name === brand.name && brand.display?.name ? brand.display.name : name);

  const now = new Date();
  const replacements = {
    '{botName}': displayName(menuData.botName || brand.name),
    '{owner}': menuData.ownerName || owner.ownerName,
    '{runtime}': menuData.runtime || menuData.uptime || '0s',
    '{commands}': menuData.totalCommands || '0',
    '{version}': brand.version,
    '{date}': now.toLocaleDateString(),
    '{time}': now.toLocaleTimeString(),
    '{prefix}': menuData.prefix || '.',
  };

  const parseText = (rawText) => {
    let text = rawText;
    for (const [key, value] of Object.entries(replacements)) {
      text = text.replaceAll(key, value);
    }
    return text;
  };

  const lines = [];
  const prefix = menuData.prefix || '.';

  // ── Banner ───────────────────────────────────────────────────────────
  lines.push(DIVIDER);
  lines.push(`  ${displayName(menuData.botName || brand.name)} ${toSmallcaps('Assistant')} - ${now.getFullYear()}`);
  lines.push(DIVIDER);

  // ── Greeting ─────────────────────────────────────────────────────────
  const who = menuData.pushName || menuData.userName || 'there';
  const role = menuData.role || 'Member';
  lines.push(`${toSmallcaps('Hi')} ${who} | *${role}* !!, ${greetingFor(now.getHours())}`);
  lines.push(`${toSmallcaps('How can I help you today?')} 🍃`);
  lines.push('');

  // ── PROFILE ──────────────────────────────────────────────────────────
  lines.push('   `ᑭᖇOᖴIᒪᗴ`');
  lines.push(`     ▸ ${toSmallcaps('Username')}   : \`${who}\``);
  lines.push(`     ▸ ${toSmallcaps('Status')}     : 💎 \`${role}\``);
  lines.push(`     ▸ ${toSmallcaps('Prefix')}     : \`${prefix}\``);
  lines.push('');

  // ── SYSTEM ───────────────────────────────────────────────────────────
  lines.push('   `ՏYՏTᗴᗰ`');
  lines.push(`     ▸ ${toSmallcaps('Bot Name')}   : \`${displayName(menuData.botName || brand.name)}\``);
  lines.push(`     ▸ ${toSmallcaps('Owner')}      : \`{owner}\``);
  lines.push(`     ▸ ${toSmallcaps('Version')}    : \`v{version}\``);
  lines.push(`     ▸ ${toSmallcaps('Commands')}   : \`{commands}\``);
  lines.push(`     ▸ ${toSmallcaps('Uptime')}     : \`{runtime}\``);
  lines.push('');

  // ── Badge legend ─────────────────────────────────────────────────────
  lines.push(`┌-------○ 「 🤖 ${boldSans('Keterangan')} 」`);
  lines.push(`| Ⓞ = ${toSmallcaps('owner only')}`);
  lines.push(`| ⓟ = ${toSmallcaps('premium only')}`);
  lines.push(`| Ⓥ = ${toSmallcaps('vip only')}`);
  lines.push(`| Ⓛ = ${toSmallcaps('needs limit')}`);
  lines.push(`| Ⓐ = ${toSmallcaps('admin only')}`);
  lines.push(BLOCK_BOTTOM);
  lines.push('');

  // ── Categories: one framed block each ────────────────────────────────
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

  // ── Sign-off ─────────────────────────────────────────────────────────
  lines.push(DIVIDER);
  lines.push(`| ${channelPrivilegeLine(prefix)}`);
  lines.push(`| ${toSmallcaps('Powered by')} 〽️oonson`);
  lines.push(DIVIDER);
  lines.push(`> ${toSmallcaps('Enjoy the features')}`);

  return parseText(lines.join('\n')).replace(/\n{3,}/g, '\n\n').trimEnd();
};

export default menuTemplate;
