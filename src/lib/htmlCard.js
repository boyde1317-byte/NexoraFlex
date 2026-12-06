/**
 * @file src/lib/htmlCard.js
 * One transport for every in-chat HTML card: `GenAIaeacdsnwHtmlPrimitive`.
 *
 * Why a transport and not another builder: the envelope that makes this
 * primitive render is not obvious and it is not the same as the rest of the
 * rich-response surface. It needs a `messageSecret` (r18 clients refuse to
 * render the sandbox without one), a `botResponseId`, the certificate proof
 * chain, `forwardOrigin: 4` and `forwardedAiBotMessageInfo` — miss any of them
 * and the card silently degrades to the submessage text. Eight plugins had
 * hand-rolled copies of that envelope, each with its own drift. This module is
 * the single copy: mini-apps, dashboards and menus call `sendHtmlCard()`.
 *
 * Wire shape (device-proven, matches the scene relays 1:1):
 *   messageContextInfo { messageSecret, deviceListMetadata, botMetadata {
 *     botResponseId, verificationMetadata { proofs [{ version, useCase,
 *       signature, certificateChain }] } } }
 *   botForwardedMessage { message: { richResponseMessage {
 *     messageType: 1,
 *     submessages: [{ messageType: 2, messageText: <fallback> }],
 *     unifiedResponse: { data: base64({ response_id, sections }) },
 *     contextInfo: { forwardingScore, isForwarded, forwardedAiBotMessageInfo,
 *       forwardOrigin: 4 } } } }
 *
 * Payload safety: `payload` is a full HTML document that the recipient's client
 * executes inside its sandboxed webview. Only pass markup this bot authored or
 * vendored — never a third-party page.
 */

import crypto from 'crypto';
import { generateWAMessageFromContent } from 'baileys';
import { loadCertificateChain, VERIFICATION_SIGNATURE } from './htmlGames.js';

/** The typename every client keys the sandboxed webview on. */
export const HTML_CARD_TYPENAME = 'GenAIaeacdsnwHtmlPrimitive';

/** Bot JID the rich surfaces carry. Clients use it for the bot badge. */
const BOT_JID = '867051314767696@bot';

/** Default attribution written into the primitive. */
export const DEFAULT_SOURCE = 'nexora.dev';

/**
 * Cap on one HTML document. The whole card is base64'd inside a protobuf and
 * relayed through the socket, so an oversized payload fails at the wire, not at
 * a helpful place. 96 KB is well past a real mini-app (the vendored games run
 * 8-40 KB) and still leaves room for the envelope.
 */
export const MAX_CARD_BYTES = 96 * 1024;

const byteLength = (s) => Buffer.byteLength(String(s || ''), 'utf8');

function assertHtml(html, label = 'html') {
  if (typeof html !== 'string' || !html.trim()) {
    throw new TypeError(`${label} must be a non-empty HTML string`);
  }
  const bytes = byteLength(html);
  if (bytes > MAX_CARD_BYTES) {
    throw new Error(`${label} is ${Math.round(bytes / 1024)} KB, over the ${Math.round(MAX_CARD_BYTES / 1024)} KB card limit`);
  }
  return bytes;
}

/**
 * Wrap one HTML document in the section shape the card expects.
 * Exported because callers that assemble their own tab strips still want the
 * primitive built the one correct way.
 */
export function htmlSection(
  html,
  { url = `https://${DEFAULT_SOURCE}`, trustedSources = [DEFAULT_SOURCE], typename, tagged = false } = {}
) {
  assertHtml(html);
  return {
    // The top-level sections array carries no typename in the proven single-card
    // shape; a tab strip's entries do. `tagged` picks which.
    ...(tagged ? { __typename: 'GenAIUnifiedResponseSection' } : {}),
    view_model: {
      __typename: 'GenAISingleLayoutViewModel',
      primitive: {
        __typename: typename || HTML_CARD_TYPENAME,
        payload: html,
        ...(url ? { url } : {}),
        trusted_sources: Array.isArray(trustedSources) ? trustedSources : [],
      },
    },
  };
}

/**
 * Multi-tab card. Each tab is its own HTML document; the client paints a tab
 * strip above the webview. Shape taken from the live `.ping` galaxy surface.
 */
export function htmlTabScreens(tabs, { url, trustedSources } = {}) {
  if (!Array.isArray(tabs) || !tabs.length) throw new TypeError('tabs must be a non-empty array');
  const entries = tabs.map((tab, i) => {
    if (!tab || typeof tab !== 'object') throw new TypeError(`tab ${i} must be an object`);
    const header = String(tab.header || tab.tab_header || `Tab ${i + 1}`).trim();
    const html = tab.html ?? tab.payload;
    assertHtml(html, `tab "${header}"`);
    return {
      id: String(tab.id || `tab_${i}`),
      tab_header: header,
      sections: [htmlSection(html, { url, trustedSources, tagged: true })],
    };
  });

  return [
    {
      title: String(tabs.title || 'NEXORA MD'),
      content: [
        {
          __typename: 'FOAIDNixelButtonSheets',
          tabs: entries,
          step_entries: [],
        },
      ],
    },
  ];
}

/**
 * Build the relayable content object without touching the socket. Split out so
 * the release gate can assert the envelope offline, and so a caller can inspect
 * what it is about to send.
 *
 * Exactly one of `html`, `tabs`, `sections` is required.
 *
 * @returns {{ content: object, responseId: string, bytes: number, fallbackText: string }}
 */
export function buildHtmlCard({
  html,
  tabs,
  sections,
  embeddedScreens,
  title = 'NEXORA MD',
  fallbackText,
  url,
  trustedSources,
  quoted,
  forwarded = true,
  responseId = crypto.randomUUID(),
  disclaimer,
} = {}) {
  const modes = [html, tabs, sections, embeddedScreens].filter((v) => v !== undefined && v !== null);
  if (modes.length !== 1) {
    throw new TypeError('pass exactly one of html, tabs, sections or embeddedScreens');
  }

  let builtSections = [];
  let screens = null;
  let bytes = 0;

  if (html !== undefined) {
    bytes = assertHtml(html);
    builtSections = [htmlSection(html, { url, trustedSources })];
  } else if (tabs !== undefined) {
    screens = htmlTabScreens(tabs, { url, trustedSources });
    bytes = tabs.reduce((sum, t) => sum + byteLength(t?.html ?? t?.payload), 0);
  } else if (sections !== undefined) {
    if (!Array.isArray(sections) || !sections.length) throw new TypeError('sections must be a non-empty array');
    builtSections = sections;
    bytes = byteLength(JSON.stringify(sections));
  } else {
    if (!Array.isArray(embeddedScreens) || !embeddedScreens.length) {
      throw new TypeError('embeddedScreens must be a non-empty array');
    }
    screens = embeddedScreens;
    bytes = byteLength(JSON.stringify(embeddedScreens));
  }

  if (bytes > MAX_CARD_BYTES * 2) {
    throw new Error(`card is ${Math.round(bytes / 1024)} KB, over the multi-card limit`);
  }

  const responsePayload = {
    response_id: responseId,
    sections: builtSections,
    ...(screens ? { embedded_screens: screens } : {}),
  };

  const unified = Buffer.from(JSON.stringify(responsePayload)).toString('base64');
  const certificateChain = loadCertificateChain();
  const fallback = String(fallbackText || title || 'NEXORA');

  const forward = forwarded
    ? {
        forwardingScore: 1,
        isForwarded: true,
        forwardedAiBotMessageInfo: { botJid: BOT_JID },
        forwardOrigin: 4,
      }
    : {};

  const quote = quoted
    ? {
        stanzaId: quoted?.key?.id || quoted?.id,
        participant: quoted?.key?.participant || quoted?.participant || quoted?.key?.remoteJid,
        quotedMessage: quoted?.message ?? quoted,
      }
    : {};

  const content = {
    messageContextInfo: {
      // r18 clients require this to render the sandboxed webview at all.
      messageSecret: crypto.randomBytes(32),
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      botMetadata: {
        messageDisclaimerText: String(disclaimer ?? ''),
        botResponseId: responseId,
        ...(certificateChain.length
          ? {
              verificationMetadata: {
                proofs: [
                  {
                    version: 1,
                    useCase: 1,
                    signature: VERIFICATION_SIGNATURE,
                    certificateChain,
                  },
                ],
              },
            }
          : {}),
      },
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          submessages: [{ messageType: 2, messageText: fallback }],
          unifiedResponse: { data: unified },
          contextInfo: { ...forward, ...quote },
        },
      },
    },
  };

  return { content, responseId, bytes, fallbackText: fallback };
}

/**
 * Send an HTML card. Throws on invalid input; returns the relay result on
 * success, including the `plain` flag when rich responses are disabled.
 *
 * @param {object} sock baileys socket
 * @param {string} jid destination
 * @param {object} options see buildHtmlCard, plus `send = false` to build only
 */
export async function sendHtmlCard(sock, jid, options = {}) {
  const { quoted, ...rest } = options;
  const built = buildHtmlCard({ ...rest, quoted });

  // NEXORA_RICH_RESPONSE=0 is the documented rollback: every rich surface keeps
  // a plain-text path, and this one is the card's own fallback string.
  if (process.env.NEXORA_RICH_RESPONSE === '0') {
    const sent = await sock.sendMessage(jid, { text: built.fallbackText }, { quoted });
    return { ok: true, plain: true, key: sent?.key, responseId: built.responseId, bytes: built.bytes };
  }

  const message = await generateWAMessageFromContent(jid, built.content, {
    userJid: sock.user?.id || '0@s.whatsapp.net',
  });
  await sock.relayMessage(jid, message.message, { messageId: message.key.id });

  return {
    ok: true,
    plain: false,
    key: message.key,
    responseId: built.responseId,
    bytes: built.bytes,
  };
}

export default { sendHtmlCard, buildHtmlCard, htmlSection, htmlTabScreens, HTML_CARD_TYPENAME, MAX_CARD_BYTES };
