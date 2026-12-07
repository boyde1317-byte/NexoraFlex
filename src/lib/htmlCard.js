/**
 * @file src/lib/htmlCard.js
 * The house way to put an HTML mini-app on the wire.
 *
 * Two halves, on purpose:
 *
 *   htmlShell()    the ALPHA chrome — the full-height screen that fills the
 *                  sheet instead of floating as a small box: #08090b ground,
 *                  emerald/amber radial wash, 36px grid mask, brand row, live
 *                  pill, eyebrow, oversized headline, panel, footer.
 *   sendHtmlCard() the transport — validates the payload, builds the sections
 *                  and tab screens, and hands them to src/lib/genaiRich.js,
 *                  which owns the only botForwardedMessage envelope in the
 *                  repo (messageSecret, botResponseId, proof chain,
 *                  forwardOrigin 4, bot badge).
 *
 * That split is the whole point: a new mini-app supplies HTML and nothing else,
 * and there is exactly one envelope implementation to keep correct.
 *
 * Wire notes that cost real device testing to learn:
 *  - the payload goes in as raw UTF-8 JSON, the shape .alpha renders on device.
 *    The base64 form the games path uses is available via `dataEncoding`, but
 *    it is not the default: matching the one card we have seen work beats
 *    matching an older capture;
 *  - an empty or oversized payload must never reach the socket: a card with a
 *    blank webview is worse than a text reply.
 */

import {
  sendGenAICard,
  buildUnifiedResponse,
  buildBotForwardedEnvelope,
  buttonSheetScreen,
  tabbedScreen,
  tab,
  section,
  primitives,
} from './genaiRich.js';

export const HTML_CARD_TYPENAME = 'GenAIaeacdsnwHtmlPrimitive';

/** The webview payload rides inside the stanza, so it has a real ceiling. */
export const MAX_CARD_BYTES = 96 * 1024;

export const DEFAULT_SOURCE = 'nexora.dev';

const bytes = (s) => Buffer.byteLength(String(s ?? ''), 'utf8');

function assertHtml(html, label = 'html') {
  if (typeof html !== 'string' || !html.trim()) {
    throw new TypeError(`${label} must be a non-empty HTML string`);
  }
  const size = bytes(html);
  if (size > MAX_CARD_BYTES) {
    throw new RangeError(`${label} is ${Math.round(size / 1024)} KB, over the ${MAX_CARD_BYTES / 1024} KB card limit`);
  }
  return html;
}

/**
 * The ALPHA screen chrome. Returns a complete document; `body` is whatever
 * sits between the header row and the footer.
 *
 * Everything is inline and self-contained — the webview has no network worth
 * relying on, and a stylesheet that fails to load leaves a naked page.
 */
export function htmlShell({
  eyebrow = '',
  title = '',
  lead = '',
  body = '',
  brand = 'nexora',
  mark = '◈',
  live = '',
  liveTone = 'ok',
  footerLeft = '',
  footerRight = '',
  footerHref = '',
  minHeight = 640,
  font = 13,
} = {}) {
  const tone = {
    ok: ['rgba(52,211,153,.26)', '#6ee7b7', 'rgba(52,211,153,.07)', '#34d399'],
    warn: ['rgba(245,176,76,.3)', '#f5b04c', 'rgba(245,176,76,.08)', '#f5b04c'],
    bad: ['rgba(248,113,113,.3)', '#fca5a5', 'rgba(248,113,113,.08)', '#f87171'],
  }[liveTone] || ['rgba(52,211,153,.26)', '#6ee7b7', 'rgba(52,211,153,.07)', '#34d399'];

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
*{box-sizing:border-box}body{margin:0;background:#08090b;color:#eef1f0;font:${font}px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.screen{position:relative;max-width:640px;min-height:${minHeight}px;margin:auto;padding:22px 18px 18px;overflow:hidden;background:radial-gradient(ellipse at 82% 0%,rgba(52,211,153,.16),transparent 42%),radial-gradient(ellipse at 8% 82%,rgba(245,176,76,.07),transparent 40%),#08090b}
.grid{position:absolute;inset:0;pointer-events:none;opacity:.22;background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);background-size:36px 36px;mask-image:linear-gradient(to bottom,black,transparent 92%)}
.content{position:relative;z-index:1}
.top{display:flex;align-items:center;justify-content:space-between;margin-bottom:26px}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;letter-spacing:.2px}
.mark{width:34px;height:34px;display:grid;place-items:center;border:1px solid rgba(52,211,153,.4);border-radius:11px;color:#34d399;background:rgba(52,211,153,.08);font-size:17px}
.live{display:flex;align-items:center;gap:7px;padding:5px 11px;border:1px solid ${tone[0]};border-radius:99px;color:${tone[1]};background:${tone[2]};font-size:10px;font-weight:800}
.dot{width:7px;height:7px;border-radius:50%;background:${tone[3]};box-shadow:0 0 10px ${tone[3]}}
.eyebrow{color:#6ee7b7;font:10px/1.4 ui-monospace,monospace;letter-spacing:1.8px;text-transform:uppercase}
h1{margin:6px 0 14px;font-size:30px;line-height:1.05;letter-spacing:-1px}
.lead{margin:0 0 16px;color:#a7b0ac;font-size:12.5px;line-height:1.6}
.lead em{font-style:normal;color:#34d399}
.panel{padding:15px;border:1px solid rgba(255,255,255,.09);border-radius:15px;background:linear-gradient(145deg,rgba(20,24,27,.96),rgba(12,14,16,.96));box-shadow:0 12px 30px rgba(0,0,0,.24)}
.panel+.panel{margin-top:10px}
.panel h2{margin:0 0 9px;font-size:14px}
.row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.05);font-size:12px}
.row:last-child{border-bottom:0}
.row span{color:#89938e}
.row b{color:#eef1f0;font-weight:800;text-align:right}
.cat{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.05)}
.cat:last-child{border-bottom:0}
.cat .ico{width:26px;height:26px;display:grid;place-items:center;border-radius:9px;background:rgba(52,211,153,.08);border:1px solid rgba(52,211,153,.18);font-size:13px;flex:none}
.cat .meta{flex:1;min-width:0}
.cat .name{font-weight:800;font-size:12px}
.cat .sub{color:#7d8984;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cat .n{color:#6ee7b7;font:11px ui-monospace,monospace;font-weight:800;flex:none}
.barRow{display:flex;justify-content:space-between;margin:14px 0 5px;font-size:11px;font-weight:800;color:#d1d8d4}
.bar{height:7px;border-radius:20px;background:rgba(255,255,255,.08);overflow:hidden}
.fill{height:100%;border-radius:20px;background:linear-gradient(90deg,#34d399,#6ee7b7);box-shadow:0 0 12px rgba(52,211,153,.5)}
.chips{display:flex;flex-wrap:wrap;gap:7px;margin:14px 0 0}
.chip{padding:6px 9px;border:1px solid rgba(255,255,255,.1);border-radius:8px;color:#d1d8d4;background:rgba(255,255,255,.035);font-size:10px}
.chip b{color:#6ee7b7}
.footer{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:20px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08);color:#7d8984;font-size:10px}
.link{color:#34d399;text-decoration:none;font-weight:700}
</style></head><body><main class="screen"><div class="grid"></div><div class="content"><header class="top"><div class="brand"><span class="mark">${mark}</span><span>${brand}</span></div>${live ? `<span class="live"><span class="dot"></span>${live}</span>` : ''}</header>${eyebrow ? `<div class="eyebrow">${eyebrow}</div>` : ''}${title ? `<h1>${title}</h1>` : ''}${lead ? `<p class="lead">${lead}</p>` : ''}${body}<footer class="footer"><span>${footerLeft}</span>${footerRight ? (footerHref ? `<a class="link" href="${footerHref}" target="_blank" rel="noopener">${footerRight}</a>` : `<span>${footerRight}</span>`) : ''}</footer></div></main></body></html>`;
}

/** One tab holding one HTML payload. */
export function htmlTab({ id, header, html, url = `https://${DEFAULT_SOURCE}`, trustedSources = [DEFAULT_SOURCE] }) {
  return tab({
    id,
    header,
    sections: [htmlSection(html, { url, trustedSources })],
  });
}

/** A section wrapping one HTML payload in the Single layout. */
export function htmlSection(html, { url = `https://${DEFAULT_SOURCE}`, trustedSources = [DEFAULT_SOURCE] } = {}) {
  assertHtml(html);
  return section(primitives.html({ payload: html, url, trustedSources }));
}

/**
 * Validate a spec and return the envelope genaiRich would relay.
 *
 * Exactly one payload mode: `html` (single card), `tabs` (button sheet),
 * `screens` (prebuilt), or `sections` (raw). Anything else is a caller bug and
 * throws before a byte is sent.
 */
export function buildHtmlCard({
  html,
  tabs,
  screens,
  sections,
  title,
  screenTitle,
  url,
  trustedSources,
  fallbackText,
  responseId,
  dataEncoding,
  lead,
} = {}) {
  const modes = [html, tabs, screens, sections].filter((v) => v != null).length;
  if (modes !== 1) {
    throw new TypeError('pass exactly one of html, tabs, screens or sections');
  }

  // `lead` is the one-line markdown strip .alpha puts above its sheet. It is
  // also what the bubble shows before the webview paints.
  let resolvedSections = sections || (lead ? [section(primitives.markdown(lead))] : []);
  let resolvedScreens = screens || [];

  if (html != null) {
    resolvedSections = [htmlSection(html, { url, trustedSources })];
  } else if (tabs != null) {
    if (!Array.isArray(tabs) || !tabs.length) throw new TypeError('tabs must be a non-empty array');
    resolvedScreens = [
      buttonSheetScreen({
        title: screenTitle || title || 'Details',
        tabs: tabs.map((t, i) =>
          t?.sections ? tab(t) : htmlTab({ id: t?.id || `tab_${i}`, header: t?.header || `Tab ${i + 1}`, html: assertHtml(t?.html, `tabs[${i}].html`), url, trustedSources })
        ),
      }),
    ];
  }

  const unified = buildUnifiedResponse({ responseId, sections: resolvedSections, screens: resolvedScreens });
  const envelope = buildBotForwardedEnvelope({ unified, dataEncoding });

  return {
    envelope,
    unified,
    sections: resolvedSections,
    screens: resolvedScreens,
    responseId: unified.response_id,
    fallbackText,
  };
}

/**
 * Send one HTML card. Returns genaiRich's result, plus the responseId.
 *
 * `NEXORA_RICH_RESPONSE=0` keeps the plain-text rollback honest: the card is
 * never built and the caller's fallbackText is what the chat receives.
 */
export async function sendHtmlCard(sock, jid, spec = {}, options = {}) {
  const { fallbackText, dataEncoding, submessages, ...rest } = spec;

  if (process.env.NEXORA_RICH_RESPONSE === '0') {
    const text = fallbackText || 'Rich content is disabled on this deployment.';
    await sock.sendMessage(jid, { text }, options.quoted ? { quoted: options.quoted } : {});
    return { ok: true, plain: true, responseId: null };
  }

  // fallbackText was lifted out of `rest` above, so it has to be handed back in
  // or genaiRich's own text fallback (and the in-bubble submessage) goes empty.
  const { sections, screens, responseId, fallbackText: fallback } = buildHtmlCard({ ...rest, fallbackText });
  // dataEncoding stays at genaiRich's default (raw), the shape .alpha renders.
  const result = await sendGenAICard(
    sock,
    jid,
    {
      sections,
      screens,
      fallbackText: fallback,
      responseId,
      ...(dataEncoding ? { dataEncoding } : {}),
      // Opt-in: put the fallback text inside the bubble so a client that
      // cannot paint the card still shows something readable.
      ...(submessages && fallback ? { submessages: [{ messageType: 2, messageText: fallback }] } : {}),
    },
    options
  );
  return { ...result, responseId: result.responseId || responseId };
}

export { tabbedScreen };
