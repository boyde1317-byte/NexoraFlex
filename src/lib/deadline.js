/**
 * @file src/lib/deadline.js
 * One wall-clock budget shared by every hop of a command.
 *
 * Why this exists: a download command is a chain, not a request — scraper host
 * failover, a second extractor, an og scrape, then three media fetches. Each hop
 * had its own generous timeout and they stacked: four tioo hosts x 12s, then a
 * 60s insget POST, then a 120s video rehost, and the user watched a spinner for
 * four minutes before a failure they could have had in forty seconds.
 *
 * A deadline does not make any single hop faster. It makes the *command* bounded,
 * and it makes the error honest: whoever runs out says so, instead of every
 * later hop also burning its full timeout on a request that is already doomed.
 *
 * Usage:
 *   const deadline = startDeadline(45000);
 *   await fetch(url, { signal: AbortSignal.timeout(deadline.left(12000)) });
 *   if (deadline.expired()) throw new Error('...');
 */

/** Floor for a single hop: below this, aborting mid-flight is noise, not a signal. */
const MIN_HOP_MS = 1500;

export function startDeadline(budgetMs = 45000) {
	const total = Number.isFinite(budgetMs) && budgetMs > 0 ? budgetMs : 45000;
	const endsAt = Date.now() + total;

	return {
		total,
		/** Milliseconds left before the command's budget is gone (never negative). */
		remaining: () => Math.max(0, endsAt - Date.now()),
		expired: () => Date.now() >= endsAt,
		elapsed: () => total - Math.max(0, endsAt - Date.now()),
		/**
		 * Timeout for one hop: the hop's own preference, clamped to what is left.
		 * Returns MIN_HOP_MS when the budget is gone so a caller that ignores
		 * expired() still cannot hang forever.
		 */
		left: (hopMs = 15000) => Math.max(MIN_HOP_MS, Math.min(hopMs, endsAt - Date.now())),
		/** Throw once the budget is spent, naming the stage that ran out. */
		assert: (stage) => {
			if (Date.now() >= endsAt) {
				throw new Error(`gave up after ${Math.round(total / 1000)}s (${stage} was still not done) — try again in a minute`);
			}
		},
	};
}

export default { startDeadline };
