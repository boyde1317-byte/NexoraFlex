import { resolveDisplayIdentity, mentionChip } from '../../lib/identity.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js'
import { listStickerCommands } from '../../lib/stickerCommand.js'
import { replyTable } from '../../lib/cosmetics.js'
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Show all registered sticker to command mappings',
  empty: 'No sticker commands registered yet.\nUse *{prefix}addsticker <command>* while replying to a sticker.',
  caption: 'REGISTERED STICKER COMMANDS ({length})',
  message: 'Command',
  message2: 'Hash',
  message3: 'Added by',
};

export default {
  name: 'liststicker',
  aliases: ['stickerlist', 'stickercmds'],
  category: 'utility',
  description: TEXT.description,
  permissions: { owner: true },

  execute: async ({ m, sock , prefix }) => {
    const p = prefix || '.';
    const all = listStickerCommands()

    if (all.length === 0) {
      return m.reply(
        fill(TEXT.empty, { prefix: p })
      )
    }

    const rows = await Promise.all(all.map(async (e) => { const id = await resolveDisplayIdentity(sock, e.addedBy, null); return [`.${e.command}`, e.shortHash, id.number ? '+' + id.number : id.label]; }))

    await replyTable(m, sock, {
      caption: fill(TEXT.caption, { length: all.length }),
      rows: [[TEXT.message, TEXT.message2, TEXT.message3], ...rows],
    }, { contextInfo: buildEnrichedContextInfo() })
  }
}
