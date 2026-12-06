import assert from 'node:assert/strict';
import fs from 'node:fs';
import plugin, { buildNexoraCard, NEXORA_CARD_CONTENT } from '../src/plugins/general/nexora.js';

const source = fs.readFileSync(new URL('../src/plugins/general/nexora.js', import.meta.url), 'utf8');
const forbidden = ['Itsuki', 'Alya', 'newsletterAdminInviteMessage', 'livelocationMessage', 'crm3'];

assert.equal(plugin.name, 'nexora');
assert.ok(plugin.aliases.includes('ncard'));
assert.equal(plugin.category, 'general');
assert.equal(typeof plugin.execute, 'function');
assert.ok(NEXORA_CARD_CONTENT.title.includes('NEXORA MD'));
assert.ok(NEXORA_CARD_CONTENT.features.length >= 4);
assert.ok(source.length < 8_000, 'card source should stay compact');
for (const value of forbidden) assert.equal(source.includes(value), false, `forbidden capture string: ${value}`);

const card = buildNexoraCard({});
assert.ok(card && typeof card.send === 'function');
assert.equal(card._title, NEXORA_CARD_CONTENT.title);
assert.ok(card._sections.length >= 4, 'image, text, table and footer sections expected');
assert.ok(card._sections.some((section) => JSON.stringify(section).includes('Nexora Core v2')));
assert.equal(card._footer, NEXORA_CARD_CONTENT.footer);

console.log('nexora card checks passed');
