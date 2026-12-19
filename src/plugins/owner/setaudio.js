import fs from 'node:fs';
import path from 'node:path';
import { downloadMediaMessage } from 'baileys';
import { mediaConfig } from '../../media/mediaConfig.js';

// Edit text here
const TEXT = {
  description: 'Reply to (tag) an audio with this command to set it as the menu audio.',
  usage: '🎵 Reply to an audio message with {prefix}setaudio to make it the menu audio.',
  done: '✅ Menu audio updated — it will play under the menu now.',
  failed: '❌ Could not download that audio. Try sending it again.',
};

export default {
  name: 'setaudio',
  aliases: ['setmenuaudiofile'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,

  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';
    const quoted = m.quoted;
    const audioMsg = quoted?.msg?.audioMessage || quoted?.message?.audioMessage
      || (quoted?.type === 'audioMessage' ? quoted.msg : null);
    if (!audioMsg) return m.reply(TEXT.usage.replace('{prefix}', p));
    try {
      const dlMsg = { key: quoted.key || m.key, message: { audioMessage: audioMsg } };
      const buffer = await downloadMediaMessage(dlMsg, 'buffer', {}, {
        logger: console,
        reuploadRequest: sock.updateMediaMessage,
      });
      const dir = path.resolve(process.cwd(), 'media/audio');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'menu.mp3'), buffer);
      mediaConfig.set('menuAudio', true);
      await m.reply(TEXT.done);
    } catch {
      await m.reply(TEXT.failed);
    }
  },
};
