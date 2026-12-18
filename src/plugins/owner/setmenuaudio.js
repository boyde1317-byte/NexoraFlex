import { mediaConfig } from '../../media/mediaConfig.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Enable or disable the background menu audio message playback.",
  usagePrefixSetmenuaudioOff: "⚠️ *Usage:* `{prefix}setmenuaudio on/off`\n\n_Current setting:_ *{current}*",
  menuAudioPlaybackNow: "✅ *Menu audio playback is now turned {state}*",
};

export default {
  name: 'setmenuaudio',
  aliases: ['menuaudio', 'maudio'],
  category: 'owner',
  description: TEXT.description,
  permissions: {
    owner: true
  },
  cooldown: 2000,
  execute: async ({ m, args, prefix }) => {
    const p = prefix || '.';
    const input = args[0] ? args[0].toLowerCase() : null;

    if (!input || (input !== 'on' && input !== 'off')) {
      const current = mediaConfig.get('menuAudio') ? 'ON' : 'OFF';
      return await m.reply(fill(TEXT.usagePrefixSetmenuaudioOff, { prefix: p, current: current }));
    }

    const value = input === 'on';
    mediaConfig.set('menuAudio', value);

    await m.reply(fill(TEXT.menuAudioPlaybackNow, { state: value ? 'ON 🔊' : 'OFF 🔇' }));
  }
};
