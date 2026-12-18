#!/usr/bin/env node
import fs from 'fs';
import os from 'os';
import path from 'path';
import { parseSCPPage } from '../src/scp/indexer.js';
import { openScpStore } from '../src/scp/store.js';

const html = `<html><title>SCP-173 - SCP Foundation</title><body><div id="page-title">SCP-173</div><div id="page-content"><p>A concrete statue that moves when not observed.</p></div><div class="page-tags"><a href="/system:page-tags/tag/euclid">euclid</a></div></body></html>`;
const parsed = parseSCPPage(html, 'https://scp-wiki.wikidot.com/scp-173');
if (parsed.title !== 'SCP-173' || parsed.type !== 'scp' || !parsed.content.includes('concrete') || !parsed.tags.includes('euclid')) throw new Error('HTML parser regression');

const file = path.join(os.tmpdir(), `nexora-scp-test-${process.pid}.sqlite`);
for (const suffix of ['', '-wal', '-shm']) fs.rmSync(file + suffix, { force: true });
const store = openScpStore(file);
store.upsertPage({ ...parsed, contentHash: 'one' });
store.upsertPage({ ...parsed, rating: 2, contentHash: 'two' });
if (store.count() !== 1 || store.search('concrete').length !== 1) throw new Error('SQLite/FTS regression');
if (!store.pagesByTag('euclid').length) throw new Error('tag regression');
store.favorite('test-user', 1);
if (store.favorites('test-user').length !== 1) throw new Error('favorite regression');
store.close();
for (const suffix of ['', '-wal', '-shm']) fs.rmSync(file + suffix, { force: true });
console.log('SCP parser/store tests passed');
