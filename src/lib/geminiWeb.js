/**
 * geminiWeb.js — Gemini chat through the public web endpoint, no API key.
 *
 * Ported from the pasted client: same contract (`geminiChat(message, options)`
 * returning `{ status, response, sessionId }`, session packed as base64 JSON),
 * same anonymous bootstrap — the page's own cookies plus `cfb2h` / `FdrFJe` —
 * and the same StreamGenerate payload shape.
 *
 * What the port adds, because a chat command needs it and a one-off script
 * does not:
 *
 *   - a timeout on every request. The original had none, so a stalled socket
 *     would hang the command (and its plugin slot) indefinitely.
 *   - one automatic recovery. Anonymous sessions expire quietly and the reply
 *     comes back empty; when a caller hands in a session and gets nothing, this
 *     re-bootstraps and retries once instead of reporting a dead session.
 *   - `parseReply` exported so the wire format can be tested without a socket.
 *
 * This is not the official API. It is the same endpoint the Gemini web app
 * calls, driven without an account, which means Google's terms do not bless it
 * and the payload can change under us at any time. Treat a failure here as
 * expected weather, not a bug in the bot: `.ai` on Groq stays the dependable
 * path.
 */

import https from 'https';
import crypto from 'crypto';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36 Edg/149.0.0.0';
const HOME = 'https://gemini.google.com/app';
const ENDPOINT = 'https://gemini.google.com/_/BardChatUi/data/assistant.lamda.BardFrontendService/StreamGenerate';
const DEFAULT_TIMEOUT_MS = 45000;

const hex = (n) => crypto.randomBytes(n).toString('hex');
const uuid = () => crypto.randomUUID().toUpperCase();
const reqid = () => Math.floor(Math.random() * 900000) + 100000;
const pack = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64');

const unpack = (s) => {
  try {
    return JSON.parse(Buffer.from(s, 'base64').toString());
  } catch {
    return null;
  }
};

function request(url, options = {}) {
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;

  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request({
      protocol: u.protocol,
      hostname: u.hostname,
      port: u.port || 443,
      path: u.pathname + u.search,
      method: options.method || 'GET',
      headers: options.headers || {},
      maxHeaderSize: 1024 * 1024,
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, data }));
    });

    req.on('error', reject);
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`Gemini request timed out after ${timeoutMs}ms`)));

    if (options.body) req.write(options.body);
    req.end();
  });
}

/** Page cookies + the two build tokens the endpoint wants. */
export async function bootstrap(timeoutMs) {
  const res = await request(HOME, {
    timeoutMs,
    headers: {
      'User-Agent': UA,
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });

  const setCookies = res.headers['set-cookie'] || [];
  const cookie = setCookies.map((c) => c.split(';')[0]).join('; ');
  const html = typeof res.data === 'string' ? res.data : String(res.data);

  return {
    cookie,
    bl: (html.match(/"cfb2h":"(.*?)"/) || [])[1] || '',
    fsid: (html.match(/"FdrFJe":"(.*?)"/) || [])[1] || '',
    uid: uuid(),
  };
}

function buildBody(message, resume, uid) {
  const inner = [
    [message, 0, null, null, null, null, 0],
    ['en-US'],
    resume,
    '',
    hex(16),
    null,
    [1],
    1,
    null,
    null,
    1,
    0,
    null,
    null,
    null,
    null,
    null,
    [[0]],
    0,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    1,
    null,
    null,
    [4],
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    [2],
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    0,
    null,
    null,
    null,
    null,
    null,
    uid,
    null,
    [],
    null,
    null,
    null,
    null,
    null,
    null,
    2,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    1,
  ];

  return `f.req=${encodeURIComponent(JSON.stringify([null, JSON.stringify(inner)]))}&`;
}

/** Pulls the answer and the three ids out of the `wrb.fr` frames. */
export function parseReply(raw) {
  const out = { text: '', conversationId: null, responseId: null, replyId: null };
  let best = '';

  for (const line of (raw || '').split('\n')) {
    const s = line.trim();

    if (!s.startsWith('[["wrb.fr"')) continue;

    let outer;

    try {
      outer = JSON.parse(s);
    } catch {
      continue;
    }

    for (const row of outer) {
      if (!Array.isArray(row) || row[0] !== 'wrb.fr' || typeof row[2] !== 'string') continue;

      let body;

      try {
        body = JSON.parse(row[2]);
      } catch {
        continue;
      }

      const ids = body[1];

      if (Array.isArray(ids)) {
        if (typeof ids[0] === 'string' && ids[0].startsWith('c_')) out.conversationId = ids[0];
        if (typeof ids[1] === 'string' && ids[1].startsWith('r_')) out.responseId = ids[1];
      }

      const seg = Array.isArray(body[4]) ? body[4][0] : null;

      if (seg) {
        if (seg[0]) out.replyId = seg[0];

        if (Array.isArray(seg[1])) {
          const piece = seg[1].join('');
          if (piece.length > best.length) best = piece;
        }
      }
    }
  }

  out.text = best.trim();

  return out;
}

async function send(message, ctx, resume, timeoutMs) {
  const url = `${ENDPOINT}?bl=${encodeURIComponent(ctx.bl)}&f.sid=${encodeURIComponent(ctx.fsid)}&hl=en-US&_reqid=${reqid()}&rt=c`;

  const res = await request(url, {
    timeoutMs,
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      'User-Agent': UA,
      Origin: 'https://gemini.google.com',
      Referer: 'https://gemini.google.com/',
      'X-Same-Domain': '1',
      'x-goog-ext-525001261-jspb': JSON.stringify([1, null, null, null, hex(8), null, null, 0, [4, 6], null, null, 1, null, null, 1, null, uuid()]),
      'x-goog-ext-525005358-jspb': JSON.stringify([ctx.uid, 1]),
      'x-goog-ext-73010990-jspb': '[0,0,0]',
      'x-goog-ext-73010989-jspb': '[0]',
      Cookie: ctx.cookie,
    },
    body: buildBody(String(message), resume, ctx.uid),
  });

  return { status: res.status, reply: parseReply(res.data) };
}

function packSession(ctx, reply) {
  return pack({
    cookie: ctx.cookie,
    bl: ctx.bl,
    fsid: ctx.fsid,
    uid: ctx.uid,
    resume: [reply.conversationId, reply.responseId, reply.replyId],
  });
}

/**
 * One turn. Pass the previous `sessionId` back in to continue that thread.
 *
 * @returns {Promise<{status:number, response:string|null, sessionId:string|null, recovered?:boolean}>}
 */
export async function geminiChat(message, options = {}) {
  const timeoutMs = options.timeoutMs;
  const supplied = options.sessionId ? unpack(options.sessionId) : null;
  const resumed = supplied && supplied.cookie ? supplied : null;

  const resumeOf = (sess) => (sess && sess.resume
    ? [sess.resume[0] || '', sess.resume[1] || '', sess.resume[2] || '', null, null, null, null, null, null, '']
    : ['', '', '', null, null, null, null, null, null, '']);

  let ctx = resumed || await bootstrap(timeoutMs);
  let attempt = await send(message, ctx, resumeOf(resumed), timeoutMs);
  let recovered = false;

  // An expired anonymous session answers 200 with no text. One fresh
  // bootstrap is cheaper than telling the caller their thread is gone.
  if (!attempt.reply.text && resumed) {
    recovered = true;
    ctx = await bootstrap(timeoutMs);
    attempt = await send(message, ctx, resumeOf(null), timeoutMs);
  }

  const ok = attempt.status === 200 && Boolean(attempt.reply.text);

  return {
    status: attempt.status,
    response: attempt.reply.text || null,
    sessionId: ok ? packSession(ctx, attempt.reply) : (options.sessionId || null),
    ...(recovered ? { recovered: true } : {}),
  };
}

export default geminiChat;
