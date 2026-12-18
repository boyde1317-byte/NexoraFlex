import assert from 'node:assert/strict';
import { PUBLIC_API_KEY, requestMaika } from '../src/plugins/ai/maika.js';

const originalFetch = globalThis.fetch;
const originalKey = process.env.MAIKAVERSE_API_KEY;
const jsonResponse = (body, status) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

try {
  process.env.MAIKAVERSE_API_KEY = 'stale-test-key';
  const authHeaders = [];
  globalThis.fetch = async (_url, options) => {
    authHeaders.push(options.headers.Authorization);
    if (authHeaders.length === 1) {
      return jsonResponse({ error: { message: 'Invalid gateway API key.' } }, 403);
    }
    return jsonResponse({ choices: [{ message: { content: 'fallback worked' } }] }, 200);
  };

  assert.equal(await requestMaika('test prompt'), 'fallback worked');
  assert.deepEqual(authHeaders, ['Bearer stale-test-key', `Bearer ${PUBLIC_API_KEY}`]);

  let nonAuthCalls = 0;
  globalThis.fetch = async () => {
    nonAuthCalls += 1;
    return jsonResponse({ error: { message: 'model temporarily unavailable' } }, 503);
  };
  await assert.rejects(requestMaika('test prompt'), /model temporarily unavailable/);
  assert.equal(nonAuthCalls, 1, 'non-auth failures are not retried with another key');

  const rejectedHeaders = [];
  globalThis.fetch = async (_url, options) => {
    rejectedHeaders.push(options.headers.Authorization);
    return jsonResponse({ error: { message: 'Invalid gateway API key.' } }, 403);
  };
  await assert.rejects(requestMaika('test prompt'), /Set MAIKAVERSE_API_KEY to a current key/);
  assert.equal(rejectedHeaders.length, 2, 'both configured and bundled keys are tried at most once');
} finally {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.MAIKAVERSE_API_KEY;
  else process.env.MAIKAVERSE_API_KEY = originalKey;
}

console.log('Maika API-key fallback regression tests passed.');
