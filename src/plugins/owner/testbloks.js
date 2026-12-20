import { bloks, sendBloksCard } from '../../lib/bloksWidget.js';

// Edit text here
const TEXT = {
  description: 'Test bloksWidget A2UI card. Usage: .testbloks',
  infoBot: '╭┈┈┈┈⬡「 *ɪɴꜰᴏ ʙᴏᴛ* 」\n┃ ✧ ɴᴀᴍᴀ : NEXORA ALPHA\n┃ ✧ sᴛᴀᴛᴜs : online\n╰┈┈┈┈┈┈┈┈┈┈┈┈⬡',
  infoUser: '╭┈┈┈┈⬡「 *ɪɴꜰᴏ ᴜsᴇʀ* 」\n┃ ✧ ᴀᴄᴄᴇss : owner\n╰┈┈┈┈┈┈┈┈┈┈┈┈⬡',
  note: '╭┈┈┈┈⬡「 *ɴᴏᴛᴇ* 」\n┃ ✧ bloksWidget test\n╰┈┈┈┈┈┈┈┈┈┈┈┈⬡',
};

export default {
  name: 'testbloks',
  aliases: ['bloks'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, sock }) => {
    const widget = bloks.surface([
      bloks.card(bloks.text(TEXT.infoBot)),
      bloks.card(bloks.text(TEXT.infoUser)),
      bloks.card(bloks.text(TEXT.note)),
    ]);
    const buttons = [
      { name: 'single_select', buttonParamsJson: JSON.stringify({
        icon: 'DOCUMENT', title: 'List Command', has_multiple_buttons: true,
        sections: [{ title: 'MENU', highlight_label: 'NEXORA ALPHA', rows: [
          { header: 'MAIN', title: '◈ All features', description: 'Show all commands', id: '.fulltext' },
          { header: 'INFO', title: '◈ Ping', description: 'Ping & uptime', id: '.ping' },
        ] }],
      }) },
      { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: '📋 Menu', id: '.menu' }) },
    ];
    await sendBloksCard(sock, m.from, {
      widget, buttons,
      bottomSheet: { listTitle: 'NEXORA ALPHA', buttonTitle: 'Menu' },
      quoted: m,
    });
  },
};
