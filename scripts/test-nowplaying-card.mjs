/**
 * test-nowplaying-card.mjs — the .np card must match the payload shape that
 * actually paints on device.
 *
 * The reference is the Hoshino Ai Bot play4 payload: a legacy media envelope
 * (botMetadata.unifiedResponseMutation + passthrough jarvis_envelope) whose
 * file_metadata entries are keyed by the sandbox paths the body's
 * `![alt](path)` markers name, with the jarvis URL derived from that path.
 * Every one of those links is asserted here, because a single broken link is
 * an empty media slot and no error anywhere.
 */
import crypto from 'crypto';
import assert from 'node:assert';
import { readFile } from 'node:fs/promises';
import { AIRich } from '../src/lib/NIXCODE.js';

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

const media = (mimetype, fileLength) => ({
  fileSha256: crypto.randomBytes(32),
  fileEncSha256: crypto.randomBytes(32),
  mediaKey: crypto.randomBytes(32),
  directPath: `/v/t62.7118-24/${crypto.randomUUID()}`,
  fileLength,
  mediaKeyTimestamp: 1700000000,
  mimetype,
});

const audio = media('audio/mpeg', 4096);
const cover = media('image/jpeg', 2048);
const card = media('image/jpeg', 3072);

const root = 'sandbox://workspace/nowplaying/1700000000-test_song';
const audioResource = `${root}/test_song.mp3`;
const coverResource = `${root}/cover.jpg`;
const cardResource = `${root}/card.jpg`;

const displayText = [
  '✦ **NOW PLAYING** ✦\n\n**🎵 Test Song**\n🎤 Test Artist\n⏱ 3:12',
  `![Test Song - Test Artist](${audioResource})`,
  `![Cover](${coverResource})`,
  `![Now Playing](${cardResource})`,
  '**🎶 Lyrics**\n\n```text\nla la la\n```',
  '✦ Played with love by **NEXORA MD** ✦',
].join('\n\n');

const rich = new AIRich({ user: { id: '0@s.whatsapp.net' } })
  .setLegacyMediaEnvelope({ displayText });

rich.addJarvisMedia({ resource: audioResource, media: audio, filename: 'test_song.mp3', mediaType: 'audio', sizeBytes: 4096 });
rich.addJarvisMedia({ resource: coverResource, media: cover, filename: 'cover.jpg', mediaType: 'image' });
rich.addJarvisMedia({ resource: cardResource, media: card, filename: 'card.jpg', mediaType: 'image' });

rich.addText('✦ **NOW PLAYING** ✦');
rich.addText('**🎶 Lyrics**');
rich.addCode('text', 'la la la');
rich.addText('✦ Played with love by **NEXORA MD** ✦');

const payload = rich.build({});

const checks = [];
const check = (name, fn) => {
  try { fn(); checks.push(['ok', name]); }
  catch (err) { checks.push(['FAIL', name, err.message]); }
};

const mci = payload.messageContextInfo || {};
const richMsg = payload.botForwardedMessage?.message?.richResponseMessage || {};
const unifiedSectionsLength = (() => {
  try { return JSON.parse(Buffer.from(richMsg.unifiedResponse.data, 'base64').toString('utf8')).sections.length; }
  catch { return -1; }
})();
const ctx = richMsg.contextInfo || {};

check('messageContextInfo carries a messageSecret', () => {
  assert.ok(mci.messageSecret && mci.messageSecret.length === 32, 'messageSecret missing');
});

check('botMetadata carries the verification block', () => {
  const proof = mci.botMetadata?.verificationMetadata?.proofs?.[0];
  assert.ok(proof?.signature, 'no signature');
  assert.ok(Array.isArray(proof.certificateChain) && proof.certificateChain.length === 2, 'no certificate chain');
});

check('limitSharingV2 is present and mine', () => {
  assert.equal(mci.limitSharingV2?.initiatedByMe, true);
  assert.equal(mci.limitSharingV2?.sharingLimited, false);
});

check('the media mutation lists every uploaded medium', () => {
  const list = mci.botMetadata?.unifiedResponseMutation?.mediaDetailsMetadataList || [];
  assert.equal(list.length, 3, `expected 3 media entries, got ${list.length}`);
  for (const entry of list) {
    assert.ok(entry.id, 'media entry has no id');
    const block = entry.highResMedia || {};
    for (const field of ['fileSha256', 'mediaKey', 'fileEncSha256', 'directPath']) {
      assert.ok(block[field], `media entry is missing ${field}`);
    }
    assert.equal(typeof block.fileSha256, 'string', 'fileSha256 must be base64 on the wire');
  }
});

check('contextInfo marks it as a forwarded AI bot card', () => {
  assert.ok(ctx.forwardedAiBotMessageInfo?.botJid, 'no botJid');
  assert.equal(ctx.forwardOrigin, 5);
  assert.equal(ctx.forwardingScore, 2);
  assert.equal(ctx.botMessageSharingInfo?.forwardScore, 2);
  assert.equal(ctx.isForwarded, true);
});

check('submessages pair one-for-one with the sections', () => {
  // The repo's text cards ship sections and submessages in lockstep; keep that
  // invariant while the media rides in the mutation.
  assert.equal(richMsg.submessages.length, unifiedSectionsLength, 'submessage/section mismatch');
});

const unified = JSON.parse(Buffer.from(richMsg.unifiedResponse.data, 'base64').toString('utf8'));

check('the jarvis envelope parses', () => {
  const raw = unified.passthrough_payload?.jarvis_envelope;
  assert.ok(raw, 'no jarvis_envelope');
  assert.equal(unified.passthrough_payload.__typename, 'iEnzCommandTestAuthJobFetch');
  assert.equal(unified.passthrough_payload.envelope_schema_version, '1');
  const env = JSON.parse(raw);
  assert.equal(env.envelope_version, 1);
  assert.ok(env.stream_event_row?.display_text, 'no display_text');
});

const env = JSON.parse(unified.passthrough_payload.jarvis_envelope);
const fileMetadata = env.file_metadata || {};

check('the body is the display text', () => {
  assert.equal(env.stream_event_row.display_text, displayText);
});

check('every media marker resolves to a file_metadata entry', () => {
  const markers = [...displayText.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1]);
  assert.equal(markers.length, 3, `expected 3 media markers, found ${markers.length}`);
  for (const path of markers) {
    assert.ok(fileMetadata[path], `marker ${path} has no file_metadata entry`);
  }
});

check('each file_metadata URL is derived from its path', () => {
  for (const [path, entry] of Object.entries(fileMetadata)) {
    assert.equal(entry.url, `jarvis-media://${sha256(path)}`, `wrong url for ${path}`);
  }
});

check('each jarvis URL has a matching media mutation entry', () => {
  const ids = new Set((mci.botMetadata.unifiedResponseMutation.mediaDetailsMetadataList || []).map((e) => e.id));
  for (const entry of Object.values(fileMetadata)) {
    assert.ok(ids.has(sha256(entry.url)), `no media entry for ${entry.url}`);
  }
});

check('encrypted_media carries the transport fields', () => {
  for (const entry of Object.values(fileMetadata)) {
    const enc = entry.encrypted_media || {};
    assert.equal(enc.media_transport, 'mmg');
    assert.ok(enc.direct_path, 'no direct_path');
    assert.ok(enc.media_key_b64, 'no media_key_b64');
    assert.ok(enc.file_enc_sha256_b64, 'no file_enc_sha256_b64');
    assert.equal(enc.media_key_timestamp_ms, 1700000000 * 1000, 'timestamp must be milliseconds');
    assert.ok(['audio', 'image'].includes(enc.media_type), `bad media_type ${enc.media_type}`);
  }
  assert.equal(fileMetadata[audioResource].encrypted_media.media_type, 'audio');
  assert.equal(fileMetadata[coverResource].encrypted_media.media_type, 'image');
});

check('the stream row has the assistant event fields', () => {
  const row = env.stream_event_row;
  for (const field of ['occurred_at_ms', 'parent_agent_id', 'reply_to_message_id', 'session_id', 'message_id']) {
    assert.ok(row[field], `stream row is missing ${field}`);
  }
  assert.equal(row.event_name, 'message.assistant');
  assert.equal(row.role, 'assistant');
  assert.equal(row.visibility, 'public');
});

check('sections still carry the text and the lyrics sheet', () => {
  const types = (unified.sections || []).map((s) => s.view_model?.primitive?.__typename);
  assert.ok(types.includes('GenAIMarkdownTextUXPrimitive'), 'no text primitive');
  assert.ok(types.includes('GenAICodeUXPrimitive'), 'no code primitive');
});

// ── both card senders must ship the sheet ────────────────────────────────
// .np and .testplay cannot be exercised without network, so pin the wiring
// that was missing: the shared lookup plus the heading and the code sheet.
check('the card no longer rides the dead hosted download helpers', async () => {
  const source = await readFile(new URL('../src/plugins/media/nowplaying.js', import.meta.url), 'utf8');
  for (const dead of ['youtubeAudioBuffer', 'youtubeSearch']) {
    assert.ok(!source.includes(dead), `.np still calls ${dead}, which fails with a backend error`);
  }
});

check('every Now Playing sender wires the lyric sheet', async () => {
  const senders = [
    'src/plugins/media/nowplaying.js',
    'src/plugins/owner/playtest.js',
  ];
  for (const file of senders) {
    const source = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.ok(source.includes('lookupLyrics'), `${file} does not use the shared lyrics lookup`);
    assert.ok(source.includes('ytdlpDownload'), `${file} does not download through yt-dlp`);
    assert.ok(source.includes("addCode('text'"), `${file} never adds the code sheet`);
    assert.ok(source.includes('Lyrics**'), `${file} has no lyrics heading`);
  }
});

// ── the lyric sheet is the code block the reference shows ─────────────────
check('the lyrics ride as a GenAICodeUXPrimitive sheet', () => {
  const codeSection = unified.sections.find(
    (sec) => sec?.view_model?.primitive?.__typename === 'GenAICodeUXPrimitive',
  );
  assert.ok(codeSection, 'no code section in the card');
  const prim = codeSection.view_model.primitive;
  assert.equal(prim.language, 'text', 'the sheet must be a text code block');
  assert.ok(Array.isArray(prim.code_blocks) && prim.code_blocks.length, 'code_blocks is empty');
  assert.ok(
    prim.code_blocks.map((b) => b.content).join('').includes('la la la'),
    'the lyrics text is missing from the sheet',
  );
  const sub = richMsg.submessages.find((sm) => sm.messageType === 5);
  assert.ok(sub?.codeMetadata?.codeBlocks, 'no CODE (5) submessage paired with the sheet');
});

check('the body names the sheet before the fenced lyrics', () => {
  const body = env.stream_event_row.display_text;
  const heading = body.indexOf('**🎶 Lyrics**');
  assert.ok(heading > -1, 'the body has no lyrics heading');
  assert.ok(body.indexOf('```text') > heading, 'the fenced lyrics block is missing');
  assert.ok(body.includes('la la la'), 'the lyrics text never reaches the body');
});

// ── the ordinary (non-media) rich card must keep its old shape ────────────
const plain = new AIRich({ user: { id: '0@s.whatsapp.net' } })
  .setTitle('Sources')
  .addText('a plain card')
  .build({});
const plainCtx = plain.botForwardedMessage.message.richResponseMessage.contextInfo;

check('a text card still uses the standard envelope', () => {
  assert.equal(plainCtx.forwardOrigin, 4, 'forwardOrigin changed for plain cards');
  assert.equal(plainCtx.forwardingScore, 1, 'forwardingScore changed for plain cards');
  assert.ok(plainCtx.forwardedAiBotMessageInfo?.botJid, 'plain card lost its botJid');
  assert.ok(plain.messageContextInfo.deviceListMetadata !== undefined, 'plain card lost deviceListMetadata');
  assert.ok(!plain.messageContextInfo.botMetadata?.verificationMetadata, 'verification block leaked into a text card');
  assert.ok(!plain.messageContextInfo.limitSharingV2, 'limitSharingV2 leaked into a text card');
});

let failed = 0;
console.log('.np card payload');
for (const [status, name, detail] of checks) {
  if (status === 'FAIL') failed++;
  console.log(`  ${status === 'ok' ? 'ok  ' : 'FAIL'} — ${name}${detail ? ` (${detail})` : ''}`);
}
console.log(`\n${checks.length - failed}/${checks.length} card checks passed`);
process.exit(failed ? 1 : 0);
