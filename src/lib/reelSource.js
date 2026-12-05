/**
 * @file src/lib/reelSource.js
 * Turn a *share link* into the three assets a reel card actually needs.
 *
 * Why this exists: `AIRich.addReels` takes a direct video URL. Handed a page
 * link (instagram.com/reel/..., vm.tiktok.com/..., fb.watch/...) it used to
 * rehost the HTML document as if it were an mp4, and the client painted a dead
 * white tile with an x in the corner. Resolving the link first is the only way
 * the primitive gets something it can decode.
 *
 * Contract: throws a plain Error with a human-readable message when the link is
 * not a playable video; callers decide how to present that. Never returns an
 * unverified page URL dressed up as a video.
 */

import {
	instagramDownload,
	tiktokDownload,
	facebookDownload,
	twitterDownload,
	sniffIsVideo,
} from './downloader.js';
import { insgetInstagramMedia } from './insgetInstagram.js';
import { startDeadline } from './deadline.js';

/** Direct file links we can hand straight to the card. */
const DIRECT_VIDEO = /\.(mp4|m4v|mov|webm)(?:$|[?#])/i;

const hostOf = (url) => {
	try {
		return new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
	} catch {
		return '';
	}
};

/**
 * The scraper backends stamp their own reseller handle ("@prm2.0") into the
 * `creator` field on every extraction, so it is never the uploader. Only trust
 * a creator value that does not look like the vendor.
 */
const cleanCreator = (value) => {
	const v = String(value ?? '').trim();
	if (!v) return '';
	// Reseller handles and extractor placeholders, never the uploader.
	if (/^@?(prm2|instagram|insta|ig)$/i.test(v)) return '';
	if (/instagram\.com|i\.instagram/i.test(v)) return '';
	return v.startsWith('@') ? v : `@${v}`;
};

/**
 * instagram.com/<username>/reel/<id>/ carries the uploader in the path; the
 * canonical /reel/<id>/ form does not, so this is best-effort.
 */
const creatorFromIgPath = (url) => {
	try {
		const parts = new URL(url).pathname.split('/').filter(Boolean);
		const kindAt = parts.findIndex((p) => /^(reel|reels|p|tv)$/i.test(p));
		if (kindAt > 0) return cleanCreator(parts[kindAt - 1]);
	} catch {
		/* ignore */
	}
	return '';
};

/**
 * Instagram's og:title is "<Display name> on Instagram: \"<caption>\"" — the
 * only place a canonical /reel/<id>/ link names the uploader at all.
 */
const parseIgTitle = (title) => {
	const m = String(title || '').match(/^(.*?)\s+on Instagram(?:\s*[:,-]?\s*["\u201c]?(.*?)["\u201d]?)?\s*$/s);
	if (!m) return { creator: '', caption: '' };
	return { creator: cleanCreator(m[1]), caption: decodeEntities(m[2] || '').trim() };
};

/** Read og:title / og:image off a page as a last-resort thumbnail + caption. */
async function readOpenGraph(url, timeoutMs = 8000) {
	try {
		const res = await fetch(url, {
			headers: {
				// Instagram serves its og tags to crawler UAs; a desktop Chrome UA
				// gets the login wall with no metadata in it.
				'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
				'Accept-Language': 'en-US,en;q=0.9',
			},
			redirect: 'follow',
			signal: AbortSignal.timeout(timeoutMs),
		});
		if (!res.ok) return {};
		const html = await res.text();
		const pick = (prop) => {
			const re = new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
			const alt = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${prop}["']`, 'i');
			return (html.match(re) || html.match(alt) || [])[1] || '';
		};
		return {
			title: decodeEntities(pick('og:title')),
			image: decodeEntities(pick('og:image')),
		};
	} catch {
		return {};
	}
}

const decodeEntities = (s) =>
	String(s || '')
		.replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
		.replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
		.replace(/&amp;/g, '&')
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.trim();

/** First entry in a candidate list that really is a video. */
async function firstPlayable(candidates, deadline = null) {
	for (const c of candidates) {
		if (!c?.url || !/^https?:\/\//i.test(c.url)) continue;
		// Sniffing is a full fetch per candidate; on a deadline, one is enough.
		if (deadline?.expired()) return null;
		if (await sniffIsVideo(c.url)) return c;
	}
	return null;
}

/**
 * @param {string} rawUrl share link or direct media URL
 * @param {{budgetMs?: number}} [opts] total wall-clock budget for the whole resolve
 * @returns {Promise<{videoUrl:string, thumbnailUrl:string, creator:string, title:string, source:string}>}
 */
export async function resolveReelSource(rawUrl, { budgetMs } = {}) {
	const deadline = startDeadline(budgetMs ?? (Number(process.env.REEL_RESOLVE_BUDGET_MS) || 45000));
	try {
		return await resolveWithinBudget(rawUrl, deadline);
	} catch (err) {
		// A hop that aborted because the budget ran out must read as the budget,
		// not as "The operation was aborted due to timeout" — the caller shows
		// this text to a person.
		if (deadline.expired() && /abort|timeout|timed out/i.test(err?.message || '')) {
			deadline.assert('the last route');
		}
		throw err;
	}
}

async function resolveWithinBudget(rawUrl, deadline) {
	const url = String(rawUrl ?? '').trim();
	if (!/^https?:\/\//i.test(url)) {
		throw new Error('That is not a link I can open. Send a full https:// URL.');
	}

	if (DIRECT_VIDEO.test(url)) {
		return {
			videoUrl: url,
			thumbnailUrl: '',
			creator: '',
			title: '',
			source: hostOf(url).includes('instagram') ? 'IG' : 'WEB',
		};
	}

	const host = hostOf(url);

	if (/(^|\.)instagram\.com$|(^|\.)instagr\.am$/.test(host)) {
		// Metadata only — a slow og scrape must not eat the budget the media
		// routes need, so it gets a slice and its failure is already silent.
		const og = await readOpenGraph(url, deadline.left(8000));
		const fromTitle = parseIgTitle(og.title);
		const creator = creatorFromIgPath(url) || fromTitle.creator;
		const caption = fromTitle.caption;

		// Route 1: the tioo scraper hands back direct URLs, which is the cheap
		// path. Its allowance is shared and runs dry (HTTP 401) most days, so a
		// failure here is expected, not exceptional.
		try {
			deadline.assert('the scraper route');
			const items = await instagramDownload(url, {
				maxRetries: 1,
				timeout: Math.max(4000, Math.min(9000, deadline.remaining())),
			});
			const playable = await firstPlayable(items, deadline);
			if (playable) {
				return {
					videoUrl: playable.url,
					thumbnailUrl: playable.thumbnail || og.image || '',
					creator: creator || cleanCreator(playable.creator),
					title: decodeEntities(playable.title) || caption || '',
					source: 'IG',
				};
			}
		} catch (err) {
			console.warn('[reelSource] instagram scraper route failed:', err.message);
		}

		// Route 2: insget.net. Independent of the tioo quota, but it hands back
		// bytes over a tokenised POST, so the card has to rehost a buffer.
		deadline.assert('the backup extractor');
		const media = await insgetInstagramMedia(url, { timeoutMs: deadline.left(45000) });
		const video = media.find((m) => m.isVideo);
		if (!video) {
			throw new Error('That Instagram link has no video in it. Reels and video posts only; a photo post belongs to .ig.');
		}
		return {
			videoBuffer: video.buffer,
			videoMime: video.mimetype,
			thumbnailUrl: og.image || '',
			creator: creator || cleanCreator(video.username),
			title: caption || '',
			source: 'IG',
		};
	}

	if (/(^|\.)tiktok\.com$/.test(host)) {
		deadline.assert('the TikTok route');
		const data = await tiktokDownload(url);
		const playable = await firstPlayable([{ url: data.video, thumbnail: data.thumbnail }]);
		if (!playable) throw new Error('TikTok returned no playable video for that link.');
		return {
			videoUrl: playable.url,
			thumbnailUrl: data.thumbnail || '',
			creator: cleanCreator(data.author),
			title: decodeEntities(data.title) || '',
			source: 'TT',
		};
	}

	if (/(^|\.)facebook\.com$|(^|\.)fb\.watch$/.test(host)) {
		deadline.assert('the Facebook route');
		const data = await facebookDownload(url);
		const playable = await firstPlayable([{ url: data.hd }, { url: data.sd }]);
		if (!playable) throw new Error('Facebook returned no playable video for that link.');
		return {
			videoUrl: playable.url,
			thumbnailUrl: '',
			creator: '',
			title: decodeEntities(data.title) || '',
			source: 'FB',
		};
	}

	if (/(^|\.)(twitter\.com|x\.com)$/.test(host)) {
		deadline.assert('the X route');
		const data = await twitterDownload(url);
		const playable = await firstPlayable([{ url: data.url }]);
		if (!playable) throw new Error('X returned no playable video for that link.');
		return {
			videoUrl: playable.url,
			thumbnailUrl: '',
			creator: '',
			title: decodeEntities(data.title) || '',
			source: 'X',
		};
	}

	// Unknown host: only accept it if the URL itself is a video we can sniff.
	deadline.assert('the link probe');
	if (await sniffIsVideo(url)) {
		return { videoUrl: url, thumbnailUrl: '', creator: '', title: '', source: 'WEB' };
	}

	throw new Error(`I cannot turn ${host || 'that link'} into a playable video. Send a direct .mp4 URL, or an Instagram / TikTok / Facebook / X link.`);
}

export default { resolveReelSource };
