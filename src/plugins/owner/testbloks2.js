import { bloks, sendBloksCard } from '../../lib/bloksWidget.js';

// Edit text here
const TEXT = { description: 'bloksWidget component gallery. Usage: .testbloks2' };

export default {
  name: 'testbloks2',
  aliases: ['bloksgallery'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, sock }) => {
    const widget = bloks.surface([
      bloks.card([
        bloks.text('NEXORA ALPHA', 'h1'),
        bloks.text('Heading 2', 'h2'),
        bloks.text('Caption text', 'caption'),
        bloks.divider(),
        bloks.row([bloks.icon('star'), bloks.text('icon + row')]),
      ]),
      bloks.card([
        bloks.textField('Your name', '', 'shortText'),
        bloks.checkBox('Enable feature', true),
        bloks.slider('Volume', 0, 100, 70),
        bloks.dateTime('Pick date/time'),
      ]),
      bloks.card([
        bloks.choicePicker('Pick one', [
          { label: 'Alpha', value: 'alpha' },
          { label: 'Beta', value: 'beta' },
        ]),
        bloks.button('Tap me', { event: { name: 'tap', context: { id: 'test' } } }),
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
