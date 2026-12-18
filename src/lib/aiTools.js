// aiTools.js — the .ai tool surface: web_search / open_url (web half merged
// from aiWeb, SSRF-guarded via webClient), download_media, run_bot_tool.
// Heavy tools are owner-gated by the caller; nothing here sends on its own.
import { webClient, Providers } from './webClient.js';
import { ytdlpDownload, cleanupDownload } from './ytdlp.js';
import { downloadMediaBuffer } from './downloader.js';
import { findHtmlGame, sendHtmlGame } from './htmlGames.js';

// ---- web search / page reading ----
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

// ---- tool declarations / dispatch ----
export const TOOL_DECLARATIONS = [
  {
    type: 'function',
    function: {
      name: 'web_search',
      description: 'Search the web. Use for anything current, factual or unknown: news, prices, releases, people, places.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query' },
          max_results: { type: 'integer', description: 'How many results, 1-8. Default 6.' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'open_url',
      description: 'Open one URL and return its readable text. Use after web_search to read a result in full.',
      parameters: {
        type: 'object',
        properties: { url: { type: 'string', description: 'http(s) URL' } },
        required: ['url'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'download_media',
      description: 'Download a video or audio file from a URL (any yt-dlp supported site) and send it to this chat.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'Page or direct media URL' },
          mode: { type: 'string', enum: ['video', 'audio'], description: 'Default video' },
        },
        required: ['url'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_bot_tool',
      description: 'Run one of the bot commands in the utility, download or search categories, e.g. calc, weather, wiki, sticker. Returns its text output.',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Command name without the prefix' },
          args: { type: 'string', description: 'Arguments as one line' },
        },
        required: ['command'],
      },
    },
  },
];

const TOOL_CATEGORIES = new Set(['utility', 'download', 'search', 'web']);

/** Commands the AI may not invoke even though they sit in those categories. */
const TOOL_DENY = new Set(['delcmd', 'delcmd2', 'aicheck', 'afk', 'afk2']);

const clip = (s, n = 1500) => (String(s || '').length > n ? `${String(s).slice(0, n)}…` : String(s || ''));

/**
 * Run one tool call.
 * @returns {Promise<{ text: string, media?: object }>}
 */
export async function executeToolCall(call, ctx = {}) {
  const name = call?.name;
  const args = call?.args || {};
  const { sock, m, registry, allowHeavy } = ctx;

  if (name === 'web_search') {
    const results = await webSearch(args.query, { maxResults: Math.min(Number(args.max_results) || 6, 8) });
    if (!results.length) return { text: 'No results found.' };
    return { text: results.map((r, i) => `${i + 1}. ${r.title}\n   ${r.url}\n   ${r.snippet}`).join('\n') };
  }

  if (name === 'open_url') {
    const page = await readPage(args.url);
    return { text: `${page.title}\n\n${page.text}` };
  }

  if (name === 'download_media') {
    if (!allowHeavy) return { text: 'Downloading is restricted to the owner.' };
    const mode = args.mode === 'audio' ? 'audio' : 'video';
    const d = await ytdlpDownload(args.url, { mode, maxHeight: 720 });
    return {
      text: `Downloaded "${d.title || 'media'}" (${(d.sizeBytes / 1024 / 1024).toFixed(1)} MB, ${mode}).`,
      media: { file: d.file, dir: d.dir, mimetype: d.mimetype, title: d.title, mode },
    };
  }

  if (name === 'run_bot_tool') {
    if (!allowHeavy) return { text: 'Running bot commands through .ai is restricted to the owner.' };
    const cmd = String(args.command || '').replace(/^[.!/]/, '').toLowerCase();
    if (TOOL_DENY.has(cmd)) return { text: `\`${cmd}\` is not available to the AI.` };
    const plugin = registry?.find?.(cmd);
    if (!plugin) return { text: `No command named \`${cmd}\`.` };
    if (!TOOL_CATEGORIES.has(plugin.category)) {
      return { text: `\`${cmd}\` is in ${plugin.category}, which the AI may not run.` };
    }
    const captured = [];
    const proxy = Object.create(m);
    proxy.reply = async (text) => { captured.push(typeof text === 'string' ? text : text?.text || ''); return {}; };
    proxy.reply.info = async (text) => proxy.reply(text);
    proxy.reply.error = async (text) => proxy.reply(`Error: ${text}`);
    try {
      await plugin.execute({
        m: proxy,
        sock,
        args: String(args.args || '').split(/\s+/).filter(Boolean),
        prefix: ctx.prefix || '.',
        command: cmd,
        client: ctx.client,
        rawMessage: ctx.rawMessage,
      });
    } catch (err) {
      return { text: `\`${cmd}\` failed: ${err.message}` };
    }
    const out = captured.filter(Boolean).join('\n').trim();
    return { text: out ? clip(out) : `\`${cmd}\` produced no text output.` };
  }

  return { text: `Unknown tool ${name}.` };
}

export { findHtmlGame, sendHtmlGame, downloadMediaBuffer, cleanupDownload };
