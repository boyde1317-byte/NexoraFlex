#!/usr/bin/env node
import { syncSCP } from '../src/scp/indexer.js';
import { scpStore } from '../src/scp/store.js';

const intervalMs = Math.max(300000, Number(process.env.SCP_SYNC_INTERVAL_MS || 21600000));
const limit = Math.max(1, Number(process.env.SCP_PAGE_LIMIT || 100));
const includeNonScp = process.env.SCP_INCLUDE_NON_SCP === 'true';
let stopping = false;
let timer;

async function runSync() {
  if (stopping) return;
  try {
    const result = await syncSCP({ limit, includeNonScp });
    console.log(`[SCP] sync complete: discovered=${result.discovered} added=${result.added} changed=${result.changed} failed=${result.failed} total=${result.total}`);
  } catch (error) {
    console.error('[SCP] sync failed:', error.message);
  }
}

async function stop(signal) {
  if (stopping) return;
  stopping = true;
  if (timer) clearInterval(timer);
  console.log(`[SCP] received ${signal}; closing store`);
  scpStore.close();
  process.exit(0);
}

process.once('SIGTERM', () => stop('SIGTERM'));
process.once('SIGINT', () => stop('SIGINT'));

await runSync();
timer = setInterval(runSync, intervalMs);
console.log(`[SCP] scraper loop active; interval=${intervalMs}ms limit=${limit} includeNonScp=${includeNonScp}`);
