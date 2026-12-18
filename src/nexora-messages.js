import { strings, fill } from '../config/strings.js';

const CATEGORIES = {
  success: [strings.common.success, []],
  error: [strings.common.error, []],
  warning: [strings.common.warning, []],
  loading: [strings.common.loading, []],
  permission_denied: [strings.permissions.adminOnly, []],
  owner_only: [strings.permissions.ownerOnly, []],
  group_only: [strings.permissions.groupOnly, []],
  private_only: [strings.permissions.privateOnly, []],
  private_mode: [strings.permissions.privateMode, []],
  bot_not_admin: [strings.permissions.botNotAdmin, []],
  cooldown: [strings.common.cooldown, ['command', 'time']],
  not_found: [strings.common.notFound, ['command']],
  exec_error: [strings.common.execError, ['command', 'error']],
  welcome: [strings.greetings.welcomeUser, ['user']],
  daily_claimed: [strings.economy.dailyClaimed, []],
  daily_streak_max: [strings.economy.dailyStreakMax, []],
  level_up: [strings.economy.levelUp, ['level']],
  ping_fast: [strings.economy.pingFast, ['ms']],
  ping_normal: [strings.economy.pingNormal, ['ms']],
  ping_slow: [strings.economy.pingSlow, ['ms']],
};

export const nexoraResponses = Object.fromEntries(
  Object.entries(CATEGORIES).map(([key, [text]]) => [key, text]),
);
nexoraResponses.moderation = {
  kick: strings.group.kick,
  promote: strings.group.promote,
  demote: strings.group.demote,
  mute: strings.group.mute,
  unmute: strings.group.unmute,
  antilink: strings.group.antilink,
};
nexoraResponses.owner = {
  wake: strings.group.ownerWake,
  shutdown: strings.group.ownerShutdown,
  update: strings.group.ownerUpdate,
};
nexoraResponses.utility = {
  ping: (ms) => fill(strings.economy.ping, { ms }),
  download: strings.common.downloaded,
};

export function getRandomResponse(category, ...args) {
  const entry = CATEGORIES[category];
  if (!entry) return strings.common.handled;
  const [text, keys] = entry;
  const values = Object.fromEntries(keys.map((key, i) => [key, args[i] ?? '']));
  return fill(text, values);
}

export default { nexoraResponses, getRandomResponse };
