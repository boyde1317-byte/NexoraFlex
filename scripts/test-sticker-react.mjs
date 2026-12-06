#!/usr/bin/env node
import assert from 'node:assert/strict';

import { buildAnnotationMessage, STICKER_ANNOTATION } from '../src/lib/stickerAnnotation.js';
import { readAudioSticker } from '../src/lib/soundSticker.js';
import rstc, { selectReactionStickers } from '../src/plugins/owner/stickerReact.js';
import unrstc from '../src/plugins/owner/unrstc.js';
import {
  deleteReactionSticker,
  findReactionSticker,
  hashSticker,
  listReactionStickers,
  resetReactionStickers,
  trackSentReaction,
  takeSentReactions,
  upsertReactionSticker,
} from '../src/lib/stickerReactStore.js';
import { db } from '../src/database/db.js';

const original = db.getSettings().stickerReactions;
let passed = 0;
try {
  assert.equal(rstc.permissions.owner, true);
  assert.equal(unrstc.permissions.owner, true);
  passed += 1;

  const parentKey = { remoteJid: '123@g.us', id: 'PARENT', fromMe: false };
  const annotation = buildAnnotationMessage({ stickerMessage: { mimetype: 'image/webp' }, parentKey });
  assert.equal(annotation.messageContextInfo.messageAssociation.associationType, STICKER_ANNOTATION);
  assert.deepEqual(annotation.messageContextInfo.messageAssociation.parentMessageKey, parentKey);
  passed += 1;

  const entries = Array.from({ length: 20 }, (_, i) => ({ id: String(i), name: String(i) }));
  assert.equal(selectReactionStickers(entries, { count: 99 }).length, 20);
  assert.equal(selectReactionStickers(entries, { count: 3 }).length, 3);
  passed += 1;

  const normal = { stickerMessage: { mimetype: 'image/webp', isAnimated: false } };
  const audio = { audioStickerMessage: { message: { stickerMessage: { mimetype: 'image/webp', isAnimated: true, audioMessage: { mimetype: 'audio/ogg; codecs=opus' } } } } };
  assert.ok(readAudioSticker(normal)?.sticker);
  assert.ok(readAudioSticker(audio)?.audio);
  passed += 1;

  resetReactionStickers();
  const webp = Buffer.from('webp');
  const hash = hashSticker(webp);
  const entry = { id: 'rstc-test', name: 'Test', kind: 'sticker', webpBase64: webp.toString('base64'), hash };
  assert.equal(upsertReactionSticker(entry).created, true);
  assert.equal(upsertReactionSticker(entry).created, false);
  assert.equal(listReactionStickers().length, 1);
  assert.equal(findReactionSticker('test').id, 'rstc-test');
  passed += 1;

  trackSentReaction({ chat: '123@g.us', id: 'REACTION', parentId: 'PARENT' });
  assert.deepEqual(takeSentReactions('123@g.us', 'PARENT').map((x) => x.id), ['REACTION']);
  assert.equal(deleteReactionSticker('test'), true);
  passed += 1;
} finally {
  if (original === undefined) resetReactionStickers();
  else db.setSettings({ stickerReactions: original });
}

console.log(`sticker-react checks: ${passed} passed`);
