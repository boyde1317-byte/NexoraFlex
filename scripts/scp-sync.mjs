#!/usr/bin/env node
import path from 'path';
import { fileURLToPath } from 'url';
import { scpStore } from '../src/scp/store.js';
import { syncSCP } from '../src/scp/indexer.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const limitArg = args.find(arg => arg.startsWith('--limit='));
const limit = limitArg ? Number(limitArg.slice(8)) : Number(process.env.SCP_PAGE_LIMIT || 100);

if (args.includes('--help')) {
  console.log('Usage: npm run scp:sync [-- --limit=100] [--include-non-scp]\n       npm run scp:export [json|markdown] [output-path]');
  process.exit(0);
}

if (args[0] === 'export') {
  const format = args[1] || 'json';
  const output = args[2] || path.join(root, 'exports', `scp.${format === 'markdown' ? 'md' : 'json'}`);
  const file = format === 'markdown' ? scpStore.exportMarkdown(output) : scpStore.exportJson(output);
  console.log(`Exported ${scpStore.count()} pages to ${file}`);
  scpStore.close();
  process.exit(0);
}

const result = await syncSCP({ limit, includeNonScp: args.includes('--include-non-scp') || process.env.SCP_INCLUDE_NON_SCP === 'true' });
console.log(JSON.stringify(result, null, 2));
scpStore.close();
