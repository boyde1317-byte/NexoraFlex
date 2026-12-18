import { greetingConfig } from '../../greetings/greetingConfig.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Set greeting layout style (1 = Image, 2 = Document Card, 3 = Interactive, 4 = Minimal, 5 = Product Card).",
  imageGreeting: `• *1:* Image Greeting
`,
  documentCardGreeting: `• *2:* Document Card Greeting
`,
  interactiveCardGreeting: `• *3:* Interactive Card Greeting
`,
  minimalOneLineText: `• *4:* Minimal — one-line text mention
`,
  productCardMenuBanner: `• *5:* Product Card — menu banner, greeting as the card (Default)

`,
  currentStyleCurrent: "_Current Style:_ *Style {current}*",
  welcomeStyleOptions: "WELCOME STYLE OPTIONS",
  welcomeStyleSuccessfullyConfigured: "Welcome style successfully configured to *Style {num}: {num2}*!",
  styleName1: "Image Greeting",
  styleName2: "Document Card Greeting",
  styleName3: "Interactive Greeting",
  styleName4: "Minimal (one-line text)",
  styleName5: "Product Card (menu banner)",
};

export default {
  name: 'setwelcome',
  aliases: ['stylewelcome', 'wcstyle'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const num = parseInt(args[0], 10);
    if (isNaN(num) || ![1, 2, 3, 4, 5].includes(num)) {
      const current = greetingConfig.getStyle();
      let info = TEXT.imageGreeting;
      info += TEXT.documentCardGreeting;
      info += TEXT.interactiveCardGreeting;
      info += TEXT.minimalOneLineText;
      info += TEXT.productCardMenuBanner;
      info += fill(TEXT.currentStyleCurrent, { current: current });
      return await m.reply.info(info, TEXT.welcomeStyleOptions);
    }

    greetingConfig.setStyle(num);
    const names = {
      1: TEXT.styleName1,
      2: TEXT.styleName2,
      3: TEXT.styleName3,
      4: TEXT.styleName4,
      5: TEXT.styleName5
    };
    await m.reply.success(fill(TEXT.welcomeStyleSuccessfullyConfigured, { num: num, num2: names[num] }));
  }
};
