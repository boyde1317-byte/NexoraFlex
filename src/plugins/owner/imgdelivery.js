import { getImageDeliveryMode, setImageDeliveryMode, PLAIN } from '../../lib/imageDelivery.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Switch generated images between a normal photo and an AIRich card. Usage: .imgdelivery on|off",
  generatedImagesCurrentApplies: "*Generated images:* {current}\n\nApplies to `{prefix}generateimage`, `{prefix}imagine`, `{prefix}logo` and the themed logo shortcuts.\n\n• `{prefix}imgdelivery on` — send a normal WhatsApp photo\n• `{prefix}imgdelivery off` — send an AIRich inline image card\n\n`plain` and `rich` also work.",
  imageDelivery: "IMAGE DELIVERY",
  usagePrefixImgdeliveryOff: "Usage: `{prefix}imgdelivery on|off`\n\n• `on` (or `plain`) — normal WhatsApp photo\n• `off` (or `rich`) — AIRich inline image card",
  couldNotSaveImage: "Could not save the image delivery mode.",
  generatedImagesNowArrive: "🖼️ Generated images now arrive as *normal photos*.",
  generatedImagesNowArrive2: "🎴 Generated images now arrive as *AIRich cards*.",
  currentOnPhoto: "ON — normal photo",
  currentOffCard: "OFF — AIRich card",
};

export default {
  name: 'imgdelivery',
  aliases: ['imgstyle', 'imagedelivery', 'plainimages'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const input = args[0] ? args[0].toLowerCase() : null;

    const ON_WORDS = ['on', 'plain', 'photo', 'normal', 'image'];
    const OFF_WORDS = ['off', 'rich', 'card', 'airich'];

    if (!input) {
      const mode = getImageDeliveryMode();
      const current = mode === PLAIN ? TEXT.currentOnPhoto : TEXT.currentOffCard;
      return await m.reply.info(
        fill(TEXT.generatedImagesCurrentApplies, { current: current, prefix: p }),
        TEXT.imageDelivery
      );
    }

    let enabled;
    if (ON_WORDS.includes(input)) enabled = true;
    else if (OFF_WORDS.includes(input)) enabled = false;
    else {
      return await m.reply.warn(
        fill(TEXT.usagePrefixImgdeliveryOff, { prefix: p })
      );
    }

    const res = setImageDeliveryMode(enabled);
    if (!res.ok) {
      return await m.reply.error(res.error || TEXT.couldNotSaveImage);
    }

    if (res.value === PLAIN) {
      return await m.reply.success(
        TEXT.generatedImagesNowArrive
      );
    }
    return await m.reply.success(
      TEXT.generatedImagesNowArrive2
    );
  }
};
