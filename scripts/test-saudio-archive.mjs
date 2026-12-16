/**
 * test-saudio-archive.mjs — what `.saudio vn` says when a sound sticker was
 * sent by someone else.
 *
 * WhatsApp strips the clip out of a quoted copy, so extraction reads the bot's
 * own CRM archive instead. Three states have to be told apart, because two of
 * them are not the owner's fault and none of them is "ordinary sticker":
 *
 *   1. no archived copy at all      → the bot never stored that stanza
 *   2. archived copy, no clip       → stored before sound-sticker decoding
 *   3. archived copy with the clip  → extraction proceeds to the download
 *
 * Run: node scripts/test-saudio-archive.mjs
 */
import assert from 'node:assert';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { default: saudio } = await import(join(root, 'src/plugins/media/saudio.js'));
const store = await import(join(root, 'src/lib/crmStore.js'));

const chat = '1203630@g.us';
const STICKER = {
  url: 'https://mmg.invalid/s.webp',
  mimetype: 'image/webp',
  height: 512,
  width: 512,
  directPath: '/v/t62/x',
  fileLength: 12345,
  mediaKeyTimestamp: 1700000000,
  isAnimated: false,
};

let passed = 0;
const check = async (name, fn) => {
  await fn();
  passed += 1;
  console.log('  ok —', name);
};

/** A `.saudio vn` command replying to a sticker that carries no clip. */
const makeMessage = (stickerId) => {
  const replies = [];
  return {
    replies,
    m: {
      from: chat,
      key: { id: `CMD-${stickerId}`, remoteJid: chat, fromMe: true },
      message: { conversation: '.saudio vn' },
      type: 'conversation',
      isOwner: true,
      quoted: {
        key: { id: stickerId, remoteJid: chat, fromMe: false },
        type: 'stickerMessage',
        message: { stickerMessage: { ...STICKER } },
        download: async () => null,
      },
      reply: async (text) => { replies.push(String(text)); return {}; },
    },
  };
};

const sock = { sendMessage: async () => ({ key: { id: 'sent' } }) };
const run = async (stickerId) => {
  const { m, replies } = makeMessage(stickerId);
  await saudio.execute({ sock, m, args: ['vn'], prefix: '.' });
  return replies.join('\n');
};

console.log('.saudio archive verdicts');

await check('a sound sticker whose archive row lost the clip is not called "ordinary"', async () => {
  const id = `SAUDIO-LEGACY-${Date.now()}`;
  store.saveMessage({
    key: { id, remoteJid: chat, fromMe: false },
    messageTimestamp: 1700000000,
    message: { stickerMessage: { ...STICKER } },
  }, chat);

  const text = await run(id);
  assert(!text.includes('ordinary sticker'), 'a stored sound sticker was reported as an ordinary sticker');
  assert(text.includes('archive'), 'the refusal does not mention the archive');
  assert(text.includes('predates sound-sticker decoding'), 'the refusal does not name the cause');
});

await check('a wrapper-only archive row is named as a sound sticker', async () => {
  const id = `SAUDIO-WRAPPER-${Date.now()}`;
  store.saveMessage({
    key: { id, remoteJid: chat, fromMe: false },
    messageTimestamp: 1700000000,
    message: { audioStickerMessage: { message: { stickerMessage: { ...STICKER } } } },
  }, chat);

  const text = await run(id);
  assert(text.includes('That is a sound sticker'), 'the wrapper-only row was not recognised as a sound sticker');
  assert(text.includes('stored without the clip'), 'the cause is not stated');
});

await check('no archived copy says so instead of blaming the sticker', async () => {
  const text = await run(`SAUDIO-MISSING-${Date.now()}`);
  assert(text.includes('no archived copy'), 'a missing archive row is not reported');
  assert(!text.includes('ordinary sticker'), 'a missing archive row was reported as an ordinary sticker');
});

await check('a complete archive row reaches the download stage', async () => {
  const id = `SAUDIO-FULL-${Date.now()}`;
  store.saveMessage({
    key: { id, remoteJid: chat, fromMe: false },
    messageTimestamp: 1700000000,
    message: { audioStickerMessage: { message: { stickerMessage: {
      ...STICKER,
      audioMessage: { url: 'https://mmg.invalid/a.ogg', mimetype: 'audio/ogg; codecs=opus', seconds: 6 },
    } } } },
  }, chat);

  const text = await run(id);
  // The fixture host does not resolve, so the run stops at the download. What
  // matters is that it got there: the archive copy was found and used.
  assert(/Could not download that sticker's sound/.test(text), `the archive copy was not used: ${text.slice(0, 120)}`);
});

await check('the owner-only line reports the archive verdict', async () => {
  const id = `SAUDIO-SEEN-${Date.now()}`;
  store.saveMessage({
    key: { id, remoteJid: chat, fromMe: false },
    messageTimestamp: 1700000000,
    message: { stickerMessage: { ...STICKER } },
  }, chat);

  const text = await run(id);
  assert(text.includes('_seen (the quoted copy):'), 'the owner diagnostic line is gone');
  assert(text.includes('archived copy has no clip'), 'the diagnostic line does not report the archive state');
});

console.log(`\n${passed} archive checks passed`);
