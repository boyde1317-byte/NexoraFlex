import assert from 'node:assert/strict';
import fs from 'node:fs';
import plugin, { buildCompatibilityEnvelope, buildQuotedShape } from '../src/plugins/owner/testquotes.js';

const source = fs.readFileSync(new URL('../src/plugins/owner/testquotes.js', import.meta.url), 'utf8');
const types = ['document', 'gif', 'audio', 'contact', 'groupInvite'];
const forbidden = ['Itsuki', 'Alya', '6285165823662', '120363412274875891', '945523211_1658721416289189', 'mediaKeyTimestamp', 'forwardedNewsletterMessageInfo'];

assert.equal(plugin.name, 'testdocument');
assert.equal(plugin.category, 'owner');
assert.deepEqual(plugin.permissions, { owner: true });
assert.ok(plugin.aliases.includes('testquotes'));
for (const type of types) {
  const shape = buildQuotedShape(type);
  assert.equal(typeof shape, 'object');
  assert.equal(Object.keys(shape).length, 1);
  const envelope = buildCompatibilityEnvelope('test@s.whatsapp.net', type, shape);
  assert.equal(envelope.extendedTextMessage.contextInfo.quotedMessage, shape);
  assert.match(envelope.extendedTextMessage.text, /NEXORA COMPATIBILITY TEST/);
}
for (const value of forbidden) assert.equal(source.includes(value), false, `forbidden capture value: ${value}`);
assert.ok(source.length < 12_000, 'compatibility probe should stay compact');

console.log('quote shape checks passed');
