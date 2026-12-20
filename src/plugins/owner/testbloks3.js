import { bloks, sendBloksCard } from '../../lib/bloksWidget.js';

// Edit text here
const TEXT = { description: 'bloksWidget media components. Usage: .testbloks3' };

export default {
  name: 'testbloks3',
  aliases: ['bloksmedia'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 3000,
  execute: async ({ m, sock }) => {
    const widget = bloks.surface([
      bloks.card([
        bloks.text('Image', 'h3'),
        bloks.image('https://picsum.photos/736/414', 'largeFeature'),
        bloks.text('Avatar variant', 'caption'),
        bloks.image('https://picsum.photos/200', 'avatar'),
      ]),
      bloks.card([
        bloks.text('Video', 'h3'),
        bloks.video('https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4'),
      ]),
      bloks.card([
        bloks.text('Audio', 'h3'),
        bloks.audio('https://interactive-examples.mdn.mozilla.net/media/cc0-audio/t-rex-roar.mp3', 'T-Rex roar'),
      ]),
      bloks.list([
        bloks.text('List item 1'),
        bloks.text('List item 2'),
        bloks.text('List item 3'),
      ]),
    ]);
    await sendBloksCard(sock, m.from, {
      widget,
      buttons: [{ name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: '📋 Menu', id: '.menu' }) }],
      quoted: m,
    });
  },
};
