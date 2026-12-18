import { imageConfig } from '../../images/imageConfig.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Configure the dynamic image selection mode (static, random, or rotate).",
  usagePrefixSetimagemodeStatic: "⚠️ *Usage:* `{prefix}setimagemode <static|random|rotate>`\n\n",
  staticAlwaysUseFirst: `• *static:* Always use the first uploaded image.
`,
  randomDynamicallyRotateRandom: `• *random:* Dynamically rotate a random image per request.
`,
  rotateStablyCycleThrough: `• *rotate:* Stably cycle through each image sequentially.

`,
  currentModeCurrent: "_Current mode:_ *{current}*",
  dynamicImageSelectionMode: "✅ *Dynamic image selection mode is now set to:* *{input}*",
};

export default {
  name: 'setimagemode',
  aliases: ['imgmode', 'imode'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const input = args[0] ? args[0].toLowerCase() : null;
    const allowed = ['static', 'random', 'rotate'];

    if (!input || !allowed.includes(input)) {
      const current = imageConfig.getMenuMode();
      let msg = fill(TEXT.usagePrefixSetimagemodeStatic, { prefix: p });
      msg += TEXT.staticAlwaysUseFirst;
      msg += TEXT.randomDynamicallyRotateRandom;
      msg += TEXT.rotateStablyCycleThrough;
      msg += fill(TEXT.currentModeCurrent, { current: current.toUpperCase() });
      return await m.reply(msg);
    }

    imageConfig.setMenuMode(input);
    await m.reply(fill(TEXT.dynamicImageSelectionMode, { input: input.toUpperCase() }));
  }
};
