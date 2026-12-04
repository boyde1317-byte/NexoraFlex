/**
 * aiWeb.js — the web half of the .ai tool surface.
 *
 * Two primitives, both SSRF-guarded through webClient:
 *   webSearch(query)  → [{ title, url, snippet }]
 *   readPage(url)     → { title, text }   (HTML stripped, capped)
 *
 * DuckDuckGo's HTML endpoint needs no key; its instant-answer JSON is the
 * fallback when the scrape yields nothing.
 */
import { webClient, Providers } from './webClient.js';

const UA = 'Mozilla/5.0 (compatible; NexoraBot/2.2; +https://github.com/boyde1317-byte/NexoraFlex)';

const stripTags = (html) => String(html || '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/&quot;/gi, '"')
  .replace(/&#39;/gi, "'")
  .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
  .replace(/\s+/g, ' ')
  .trim();

const decodeBingLink = (href) => {
  // Bing wraps hits as /ck/a?...&u=a1<base64url of the real URL>
  const raw = String(href || '').replace(/&amp;/g, '&');
  const m = /[?&]u=a1([^&]+)/.exec(raw);
  if (!m) return raw;
  try {
    return Buffer.from(m[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  } catch {
    return String(href || '');
  }
};

const decodeDdgLink = (href) => {
  // DuckDuckGo wraps results as //duckduckgo.com/l/?uddg=<encoded>
  const m = /[?&]uddg=([^&]+)/.exec(href || '');
  if (!m) return href;
  try { return decodeURIComponent(m[1]); } catch { return href; }
};

/** Search the web. Returns [] rather than throwing when every route is dry. */
export async function webSearch(query, { maxResults = 6 } = {}) {
  const q = String(query || '').trim();
  if (!q) return [];

  // Bing's result page is the reliable route from a datacentre IP; DuckDuckGo
  // blocks them and its instant-answer API only covers encyclopedic queries.
  try {
    const { data } = await webClient.fetch(
      `https://www.bing.com/search?q=${encodeURIComponent(q)}&count=${Math.min(maxResults * 2, 20)}`,
      { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' }, timeout: 15000 },
    );
    const html = String(data || '');
    const results = [];
    const blocks = html.split('<li class="b_algo"').slice(1);
    for (const block of blocks) {
      const head = /<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block);
      if (!head) continue;
      const snippet = /<p[^>]*>([\s\S]*?)<\/p>/.exec(block);
      const url = decodeBingLink(head[1]);
      if (!/^https?:\/\//i.test(url)) continue;
      results.push({
        title: stripTags(head[2]).slice(0, 160),
        url,
        snippet: stripTags(snippet ? snippet[1] : '').slice(0, 300),
      });
      if (results.length >= maxResults) break;
    }
    if (results.length) return results;
  } catch (_) { /* fall through */ }

  try {
    const data = await Providers.search(q);
    const out = [];
    if (data?.AbstractText) {
      out.push({
        title: data.Heading || q,
        url: data.AbstractURL || `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
        snippet: String(data.AbstractText).slice(0, 300),
      });
    }
    for (const topic of (data?.RelatedTopics || []).slice(0, maxResults - out.length)) {
      const t = topic?.Topics?.[0] || topic;
      if (t?.Text && t?.FirstURL) {
        out.push({ title: String(t.Text).slice(0, 120), url: t.FirstURL, snippet: String(t.Text).slice(0, 300) });
      }
    }
    return out.slice(0, maxResults);
  } catch (_) {
    return [];
  }
}

/** Fetch a page and return readable text. */
export async function readPage(url, { maxChars = 4000 } = {}) {
  const { data, headers } = await webClient.fetch(url, {
    headers: { 'User-Agent': UA },
    timeout: 20000,
  });
  const type = String(headers?.get?.('content-type') || headers?.['content-type'] || '');
  if (!/text|html|json|xml/i.test(type) && typeof data !== 'string') {
    throw new Error(`that URL is ${type || 'not text'}, so there is nothing to read`);
  }
  const raw = typeof data === 'string' ? data : JSON.stringify(data);
  const title = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw) || [])[1];
  const text = stripTags(raw);
  return {
    title: title ? stripTags(title).slice(0, 160) : url,
    text: text.length > maxChars ? `${text.slice(0, maxChars)}…[truncated]` : text,
    truncated: text.length > maxChars,
  };
}
