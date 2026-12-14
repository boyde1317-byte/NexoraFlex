/**
 * imgdelivery.js — switch how GENERATED images are delivered.
 *
 * Scope: only the image-generating commands (.generateimage / .genimage /
 * .imagine, .logo and its themed shortcuts). Every other image in the bot
 * (memes, galleries, anime, AI answers, cards) is untouched by this switch.
 *
 *   .imgdelivery            → show the current mode + usage
 *   .imgdelivery on         → normal WhatsApp photo (default)
 *   .imgdelivery off        → AIRich inlineImage card
 *
 * `plain` / `rich` are accepted as explicit synonyms for on / off.
 * The choice is persisted, so it survives restarts.
 */
import { getImageDeliveryMode, setImageDeliveryMode, PLAIN } from '../../lib/imageDelivery.js';

export default {
  name: 'imgdelivery',
  aliases: ['imgstyle', 'imagedelivery', 'plainimages'],
  category: 'owner',
  description: 'Switch generated images between a normal photo and an AIRich card. Usage: .imgdelivery on|off',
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
      const current = mode === PLAIN ? 'ON — normal photo' : 'OFF — AIRich card';
      return await m.reply.info(
        `*Generated images:* ${current}\n\n` +
        `Applies to \`${p}generateimage\`, \`${p}imagine\`, \`${p}logo\` and the themed logo shortcuts.\n\n` +
        `• \`${p}imgdelivery on\` — send a normal WhatsApp photo\n` +
        `• \`${p}imgdelivery off\` — send an AIRich inline image card\n\n` +
        `\`plain\` and \`rich\` also work.`,
        'IMAGE DELIVERY'
      );
    }

    let enabled;
    if (ON_WORDS.includes(input)) enabled = true;
    else if (OFF_WORDS.includes(input)) enabled = false;
    else {
      return await m.reply.warn(
        `Usage: \`${p}imgdelivery on|off\`\n\n` +
        `• \`on\` (or \`plain\`) — normal WhatsApp photo\n` +
        `• \`off\` (or \`rich\`) — AIRich inline image card`
      );
    }

    const res = setImageDeliveryMode(enabled);
    if (!res.ok) {
      return await m.reply.error(res.error || 'Could not save the image delivery mode.');
    }

    if (res.value === PLAIN) {
      return await m.reply.success(
        '🖼️ Generated images now arrive as *normal photos*.'
      );
    }
    return await m.reply.success(
      '🎴 Generated images now arrive as *AIRich cards*.'
    );
  }
};
