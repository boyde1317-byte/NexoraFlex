/**
 * @file src/lib/insgetInstagram.js
 * Instagram extraction that does not depend on the shared tioo quota.
 *
 * Why: `/igdl` on the tioo backends is quota-based and answers
 * "Request Failed With Code 401" once the shared allowance is spent — which is
 * most of the day. Every IG command then fails with "the scraper is
 * rate-limited", even though insget.net still serves the same public reel.
 *
 * Difference in contract: this returns *buffers*, not URLs. insget hands media
 * back through a tokenised POST, so there is no direct link to hand to a card
 * or to `sock.sendMessage({ video: { url } })`. Callers that need a URL (reel
 * cards) get the bytes and rehost them; callers that just send get the bytes.
 */

const BASE = 'https://insget.net';
const UA = 'Mozilla/5.0 (Linux; Android 15; RMX3930 Build/AP3A.240905.015.A2) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.8059.43 Mobile Safari/537.36';
const MAX_ITEMS = 10;

const IG_URL = /^https?:\/\/(www\.)?instagram\.com\/\S+/i;

function createJar() {
	const jar = { locale: 'en' };
	return {
		update(headers) {
			const cookies =
				(typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : null) ||
				(headers.get('set-cookie') ? [headers.get('set-cookie')] : []);
			for (const c of cookies) {
				const pair = c.split(';')[0];
				const i = pair.indexOf('=');
				if (i > 0) jar[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
			}
		},
		header: () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '),
		get: (k) => jar[k],
	};
}

async function call(jar, method, path, { form, xhr = false, binary = false, timeoutMs = 60000 } = {}) {
	const headers = {
		'User-Agent': UA,
		'Accept-Language': 'en-US,en;q=0.9',
		Cookie: jar.header(),
		Referer: `${BASE}/nl`,
	};
	if (method === 'POST') {
		headers['Content-Type'] = 'application/x-www-form-urlencoded';
		headers.Origin = BASE;
		const xsrf = jar.get('XSRF-TOKEN');
		if (xsrf) headers['X-XSRF-TOKEN'] = decodeURIComponent(xsrf);
		if (xhr) {
			headers['X-Requested-With'] = 'XMLHttpRequest';
			headers.Accept = 'application/json, text/javascript, */*; q=0.01';
		} else {
			headers.Accept = 'text/html,application/xhtml+xml,*/*;q=0.8';
		}
	}
	const res = await fetch(BASE + path, {
		method,
		headers,
		body: form ? new URLSearchParams(form).toString() : undefined,
		signal: AbortSignal.timeout(Math.max(1500, Math.min(60000, timeoutMs))),
	});
	jar.update(res.headers);
	const data = binary ? await res.arrayBuffer() : await res.text();
	return { status: res.status, headers: res.headers, data };
}

function parseItems(html) {
	const items = [];
	const forms = String(html).split(/<form[^>]+name="media-download-/).slice(1);
	for (const f of forms) {
		const token = /name="_token"\s+value="([^"]*)"/.exec(f)?.[1];
		const username = /name="username"\s+value="([^"]*)"/.exec(f)?.[1] || '';
		const opts = [...f.matchAll(/<option[^>]*value="([^"]+)"[^>]*>([^<]*)<\/option>/g)]
			.map((x) => ({ value: x[1], label: x[2].trim() }));
		if (token && opts.length) items.push({ token, username, opts });
	}
	return items;
}

/** Highest-numbered option wins (the labels are pixel counts / "HD"). */
function pickBest(opts) {
	const num = (o) => parseInt((o.label.match(/\d+/) || [0])[0], 10);
	const byNum = [...opts].sort((a, b) => num(b) - num(a))[0];
	if (num(byNum) > 0) return byNum;
	return opts.find((o) => /hq|hd/i.test(o.label)) || opts[0];
}

/**
 * @param {string} url public instagram post / reel / story link
 * @returns {Promise<Array<{buffer: Buffer, mimetype: string, isVideo: boolean, username: string}>>}
 */
export async function insgetInstagramMedia(url, { timeoutMs = 60000 } = {}) {
	if (!IG_URL.test(String(url || ''))) throw new Error('that is not an Instagram link');
	// One request budget for the whole exchange (page, token, fetch, media), so a
	// caller with a deadline can hand over only what it has left.
	const perCall = Math.max(1500, Math.min(60000, Math.round(timeoutMs)));

	const jar = createJar();
	const page = await call(jar, 'GET', '/nl', { timeoutMs: perCall });
	if (page.status >= 400) throw new Error(`insget returned ${page.status}`);

	const csrf =
		/name="csrf-token"\s+content="([^"]+)"/.exec(page.data)?.[1] ||
		/name="_token"\s+value="([^"]+)"/.exec(page.data)?.[1];
	const form = { url };
	if (csrf) form._token = csrf;

	const fetched = await call(jar, 'POST', '/fetch', { form, xhr: true, timeoutMs: perCall });
	let json;
	try {
		json = JSON.parse(fetched.data);
	} catch {
		throw new Error(`insget /fetch was not JSON (status ${fetched.status})`);
	}
	if (!json.status) throw new Error(json.message || 'link not supported or account is private');

	const items = parseItems(json.data || '');
	if (!items.length) throw new Error('no media in that link');

	const out = [];
	for (const it of items.slice(0, MAX_ITEMS)) {
		const opt = pickBest(it.opts);
		const media = await call(jar, 'POST', '/media-download', {
			binary: true,
			timeoutMs: perCall,
			form: { _token: it.token, action_type: 'download', username: it.username, url: opt.value },
		});
		const type = String(media.headers.get('content-type') || '').split(';')[0].trim();
		if (media.status !== 200 || !/^(video|image)\//.test(type)) continue;
		const buffer = Buffer.from(media.data);
		if (!buffer.length) continue;
		out.push({
			buffer,
			mimetype: type,
			isVideo: type.startsWith('video/'),
			username: it.username,
		});
	}

	if (!out.length) throw new Error('insget returned no downloadable media');
	return out;
}

export default { insgetInstagramMedia };
