/* global conn */
// LUNA MD "before"/"all" hook: in the old framework this ran on every message.
// In NexoraFlex it is INERT: the loader (src/core/client.js) only registers a
// plugin whose default export is an object with a string `name` and an
// `execute` function, and the dispatcher (src/core/message.js) never calls
// plugin `before`/`all` hooks. Staged as-is for future porting; do not expect
// it to run until it is rewritten as a NexoraFlex command plugin.
// Expected loader outcome: SKIPPED — no default export (named `before` export only).
//   Loader warns: [PLUGIN WARN] Skipping _afk.js: No default export found
import { fill } from '../../config/strings.js';

// Edit text here
const TEXT = {
  nameStoppedBeingAfk: "{name} stopped being AFK{value}\nFor {value2}",
  nameTagThemThey: "{name} Don't tag them!\nThey are AFK {value}\nFor {value2}",
};

export function before(m) {
	let user = global.db.data.users[m.sender];
	if (user?.afk > -1) {
		m.reply(
			fill(TEXT.nameStoppedBeingAfk, { name: (conn.getName(m.sender)), value: (user.afkReason ? ' after ' + user.afkReason : ''), value2: ((new Date() - user.afk).toTimeString()) }).trim()
		);
		user.afk = -1;
		user.afkReason = '';
	}
	let jids = [...new Set([...(m.mentionedJid || []), ...(m.quoted ? [m.quoted.sender] : [])])];
	for (let jid of jids) {
		let user = global.db.data.users[jid];
		if (!user) continue;
		let afkTime = user.afk;
		if (!afkTime || afkTime < 0) continue;
		let reason = user.afkReason;
		m.reply(
			fill(TEXT.nameTagThemThey, { name: (conn.getName(m.sender)), value: (reason ? 'with the reason ' + reason : 'without a reason'), value2: ((new Date() - afkTime).toTimeString()) }).trim()
		);
	}
	return true;
}
