import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getBotScope } from '../src/lib/botScope.js';

const messageSource = fs.readFileSync(new URL('../src/handlers/message.js', import.meta.url), 'utf8');
const middlewareSource = fs.readFileSync(new URL('../src/handlers/middleware.js', import.meta.url), 'utf8');
const aiSource = fs.readFileSync(new URL('../src/plugins/ai/ai.js', import.meta.url), 'utf8');

assert.equal(getBotScope({ user: { id: '233554213856:7@s.whatsapp.net' } }), '233554213856');
assert.equal(getBotScope({ _nexoraSessionPhone: '233000111222', user: { id: 'old@s.whatsapp.net' } }), '233000111222');
assert.notEqual(
  getBotScope({ user: { id: '233554213856@s.whatsapp.net' } }),
  getBotScope({ _nexoraSessionPhone: '233000111222' }),
);
assert.equal(getBotScope({}), 'main');

assert.match(messageSource, /\$\{botScope\}:\$\{sender\}_\$\{resolvedName\}/);
assert.match(messageSource, /u:\$\{botScope\}:\$\{sender\}/);
assert.match(messageSource, /c:\$\{botScope\}:\$\{jid\}/);
assert.match(middlewareSource, /getBotScope\(ctx\.sock\)/);
assert.match(aiSource, /\$\{getBotScope\(sock\)\}:\$\{m\.sender\}_aictl/);
assert.match(aiSource, /\$\{getBotScope\(sock\)\}:\$\{m\.sender\}_saudio/);

console.log('bot scope cooldown checks passed');
