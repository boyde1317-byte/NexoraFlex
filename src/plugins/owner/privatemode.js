// Edit text here
const TEXT = {
  description: "Toggle private (silent) mode. Usage: .privatemode on | .privatemode off",
  privateModeAmCompletely: `🔒 *Private mode ON* — I am completely silent to everyone except you. You can still use me normally.

Only you can turn it back off: *.privatemode off*`,
  privateModeOffAnswer: "🔓 *Private mode OFF* — I answer commands again.",
};

const ENABLE_WORDS = new Set(['enable', 'on', 'true', '1']);
const DISABLE_WORDS = new Set(['disable', 'off', 'false', '0']);

export default {
  name: 'privatemode',
  aliases: ['silent', 'silentmode'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 2000,
  permissions: { owner: true },
  execute: async ({ m, args, db, sock }) => {
    const word = (args[0] || '').toLowerCase();
    let want;
    if (ENABLE_WORDS.has(word)) want = true;
    else if (DISABLE_WORDS.has(word)) want = false;
    // No on/off word: flip the current value.
    const current = !!db.getSessionSettings(sock).silentMode;
    const enable = want !== undefined ? want : !current;
    db.setSessionSettings(sock, { silentMode: enable });
    if (enable) {
      return m.reply(TEXT.privateModeAmCompletely);
    }
    return m.reply(TEXT.privateModeOffAnswer);
  },
};
