import assert from 'node:assert/strict';
import { chunkSCPText, formatSCPHeader, SCP_TEXT_CHUNK_SIZE } from '../src/scp/message.js';

const article = `${'Special Containment Procedures preserve the original wording.\n'.repeat(95)}End of file.`;
const chunks = chunkSCPText(article);
assert.ok(chunks.length > 1, 'long SCP entries are split into multiple messages');
assert.ok(chunks.every((chunk) => chunk.length <= SCP_TEXT_CHUNK_SIZE), 'each message remains within the safe WhatsApp chunk size');
assert.equal(chunks.join(''), article, 'chunking preserves all article text, including spaces and newlines');
assert.deepEqual(chunkSCPText(''), []);
assert.equal(chunkSCPText('abc', 3).join(''), 'abc');

const header = formatSCPHeader({
  title: 'SCP-085',
  url: 'https://scp-wiki.wikidot.com/scp-085',
  rating: 1924,
  author: 'Example Author',
  tags: ['visual', 'sapient'],
  image_caption: 'Static reproduction of SCP-085',
});
assert.match(header, /SCP-085/);
assert.match(header, /https:\/\/scp-wiki\.wikidot\.com\/scp-085/);
assert.match(header, /Static reproduction of SCP-085/);
assert.match(header, /SCP Wiki · see linked article for license and image credits/);

console.log('SCP message formatting tests passed.');
