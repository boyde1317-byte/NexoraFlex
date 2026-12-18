#!/usr/bin/env node
import fs from 'fs';
import os from 'os';
import path from 'path';
import { parseSCPPage } from '../src/scp/indexer.js';
import { openScpStore } from '../src/scp/store.js';

const html = `<html><title>SCP-173 - SCP Foundation</title><body><div id="page-title">SCP-173</div><div id="page-content"><div class="scp-image-block"><img src="https://scp-wiki.wdfiles.com/local--files/scp-173/173.png" alt="SCP-173"/><div class="scp-image-caption"><p>Concrete statue rendering</p></div></div><p>A concrete statue that moves when not observed.</p></div><div class="page-tags"><a href="/system:page-tags/tag/euclid">euclid</a></div></body></html>`;
const parsed = parseSCPPage(html, 'https://scp-wiki.wikidot.com/scp-173');
if (parsed.title !== 'SCP-173' || parsed.type !== 'scp' || !parsed.content.includes('concrete') || !parsed.tags.includes('euclid')) throw new Error('HTML parser regression');
if (parsed.imageUrl !== 'https://scp-wiki.wdfiles.com/local--files/scp-173/173.png' || parsed.imageCaption !== 'Concrete statue rendering') throw new Error('image extraction regression');
const socialImage = parseSCPPage('<html><head><meta property="og:image" content="https://scp-wiki.wdfiles.com/social/scp-cover.png"></head><body><div id="page-title">SCP-999</div><div id="page-content"><p>A friendly creature.</p></div></body></html>', 'https://scp-wiki.wikidot.com/scp-999');
if (socialImage.imageUrl !== 'https://scp-wiki.wdfiles.com/social/scp-cover.png') throw new Error('social image fallback regression');

const file = path.join(os.tmpdir(), `nexora-scp-test-${process.pid}.sqlite`);
for (const suffix of ['', '-wal', '-shm']) fs.rmSync(file + suffix, { force: true });
const store = openScpStore(file);
store.upsertPage({ ...parsed, contentHash: 'one' });
store.upsertPage({ ...parsed, rating: 2, contentHash: 'two' });
if (store.count() !== 1 || store.search('concrete').length !== 1) throw new Error('SQLite/FTS regression');
const storedPage = store.getById(1);
if (storedPage.image_url !== parsed.imageUrl || storedPage.image_caption !== parsed.imageCaption) throw new Error('image metadata persistence regression');
if (!store.pagesByTag('euclid').length) throw new Error('tag regression');
store.favorite('test-user', 1);
if (store.favorites('test-user').length !== 1) throw new Error('favorite regression');
store.close();
for (const suffix of ['', '-wal', '-shm']) fs.rmSync(file + suffix, { force: true });
console.log('SCP parser/store tests passed');
