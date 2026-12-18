# SCP Foundation indexer

NexoraFlex now includes a standalone SCP Foundation indexer for the official English SCP Wiki. The initial corpus is SCP articles; setting `SCP_INCLUDE_NON_SCP=true` also permits Tales and other discovered page types. The indexer stores pages, normalized tags, favorites, sync state, and an FTS5 search index in `SCP_DB_PATH`.

Run an incremental batch with `npm run scp:sync -- --limit=100`. The crawler uses one request at a time, waits at least `SCP_THROTTLE_MS` between requests, sends a descriptive User-Agent, and retries transient HTTP failures with exponential backoff. Its checkpoint rotates through the discovered sitemap/list URLs, so later runs revisit older pages for edits instead of permanently stopping at the first end-of-list boundary.

Export the current index with `npm run scp:export -- json exports/scp.json` or `npm run scp:export -- markdown exports/scp.md`. In WhatsApp, users can run `.scp search <query>`, `.scp random`, `.scp tags`, `.scp tag <tag>`, `.scp favorite <id|url>`, `.scp unfavorite <id|url>`, and `.scp favorites`. Only the configured owner can run `.scp sync`.

The source is `https://scp-wiki.wikidot.com/`. SCP Wiki content is generally licensed under Creative Commons Attribution-ShareAlike 3.0 unless a page states otherwise; exported or redistributed content should preserve the source URL and attribution/license terms.
