import { bloks, sendBloksCard } from '../../lib/bloksWidget.js';

// Edit text here
const TEXT = { description: 'All 18 bloksWidget components in one surface. Usage: .testbloksall' };

export default {
  name: 'testbloksall',
  aliases: ['bloksall', 'allbloks'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, sock }) => {
    const widget = bloks.surface([
      bloks.card([
        bloks.text('NEXORA ALPHA — all 18', 'h1'),
        bloks.divider(),
        bloks.row([bloks.icon('star'), bloks.text('icon + row')]),
        bloks.row(['https://raw.githubusercontent.com/boyde1317-byte/Uploads/main/bloks/slice1.jpg','https://raw.githubusercontent.com/boyde1317-byte/Uploads/main/bloks/slice2.jpg','https://raw.githubusercontent.com/boyde1317-byte/Uploads/main/bloks/slice3.jpg'].map(u => bloks.image(u, 'mediumFeature'))),
        bloks.video('https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4'),
        bloks.audio('https://interactive-examples.mdn.mozilla.net/media/cc0-audio/t-rex-roar.mp3', 'T-Rex roar'),
      ]),
      bloks.card([
        bloks.textField('Your name', '', 'shortText'),
        bloks.checkBox('Enable feature', true),
        bloks.slider('Volume', 0, 100, 70),
        bloks.dateTime('Pick date/time'),
        bloks.choicePicker('Pick one', [
          { label: 'Alpha', value: 'alpha' },
          { label: 'Beta', value: 'beta' },
        ]),
        bloks.button('Tap me', { event: { name: 'tap', context: { id: 'all18' } } }),
      ]),
      bloks.list([
        bloks.text('List item 1'),
        bloks.text('List item 2'),
        bloks.text('List item 3'),
      ]),
      bloks.tabs([
        { title: 'Tab 1', child: bloks.text('First tab content') },
        { title: 'Tab 2', child: bloks.text('Second tab content') },
      ]),
      bloks.modal('Open modal', bloks.text('Modal content here')),
    ]);
    await sendBloksCard(sock, m.from, {
      widget,
      buttons: [{ name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: '📋 Menu', id: '.menu' }) }],
      quoted: m,
    });
  },
};
