/**
 * aiTools.js — the tool surface for `.ai`.
 *
 * Four tools, deliberately narrow:
 *   web_search      read the open web
 *   open_url        read one page as text
 *   download_media  pull a video/audio file off the web (yt-dlp catalog)
 *   run_bot_tool    run one of the bot's own utility/download/search commands
 *
 * download_media and run_bot_tool cost bandwidth and can post media, so the
 * caller gates them to the owner. Everything here returns plain data; nothing
 * sends a message on its own.
 */
import { webSearch, readPage } from './aiWeb.js';
import { ytdlpDownload, cleanupDownload } from './ytdlp.js';
import { downloadMediaBuffer } from './downloader.js';
import { findHtmlGame, sendHtmlGame } from './htmlGames.js';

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
export default { TOOL_DECLARATIONS, executeToolCall };
