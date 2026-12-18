import { createHash } from 'crypto';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Register in the bot database and claim the RPG starter pack.',
  already: 'You have already registered in the database. Want to re-register? Use *{prefix}unregister* first.',
  usage: 'Enter your Name.Age\nExample: `{prefix}verify Alex.17`',
  emptyName: 'Name cannot be empty.',
  emptyAge: 'Age cannot be empty.',
  tooOld: 'Way too old, seriously.',
  tooYoung: 'Sorry — under-{minAge}s are not allowed in.',
  success: '─── USER INFO ───\n• Name: {name}\n• Age: {age} Years\n• Status: Success\n• Serial: {serial}\n\n── STARTER PACK ──\n• Axe: {axe} ({axeDurability} Durability)\n• Pickaxe: {pickaxe} ({pickaxeDurability} Durability)\n\n✅ Registration successful — you are user number {count}.',
};

const Reg = /\|?(.*)([.|] *?)([0-9]*)$/i;

export default {
  name: 'verify',
  aliases: ['reg'],
  category: 'general',
  description: TEXT.description,
  cooldown: 5000,
  execute: async ({ m, sock, args, prefix, db }) => {
    const p = prefix || '.';
    const user = db.getUser(m.sender);
    const text = args.join(' ');

    if (user.registered === true) {
      return m.reply.warn(fill(TEXT.already, { prefix: p }));
    }
    if (!Reg.test(text)) {
      return m.reply.warn(fill(TEXT.usage, { prefix: p }));
    }

    const [, name, , ageRaw] = text.match(Reg);
    if (!name || !name.trim()) return m.reply.warn(TEXT.emptyName);
    if (!ageRaw) return m.reply.warn(TEXT.emptyAge);
    const age = parseInt(ageRaw, 10);
    if (age > 50) return m.reply.warn(TEXT.tooOld);
    if (age < 12) return m.reply.warn(fill(TEXT.tooYoung, { minAge: 12 }));

    user.name = name.trim();
    user.age = age;
    user.regTime = Date.now();
    user.registered = true;
    user.axe = 1;
    user.axedurability = 30;
    user.pickaxe = 1;
    user.pickaxedurability = 40;
    db.save();

    const sn = createHash('md5').update(m.sender).digest('hex');
    const registeredCount = Object.values(db.data.users || {}).filter((v) => v.registered === true).length;

    let pp = null;
    try { pp = await sock.profilePictureUrl(m.sender, 'image'); } catch (_) {}

    const cap = fill(TEXT.success, {
      name: name.trim(), age, serial: sn,
      axe: user.axe, axeDurability: user.axedurability,
      pickaxe: user.pickaxe, pickaxeDurability: user.pickaxedurability,
      count: registeredCount,
    });

    if (pp) {
      try {
        await sock.sendMessage(m.from, { image: { url: pp }, caption: cap }, { quoted: m });
        return;
      } catch (_) { /* fall through to text */ }
    }
    await m.reply(cap);
  },
};
