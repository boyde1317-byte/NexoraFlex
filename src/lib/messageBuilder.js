/**
 * messageBuilder.js — chain-method message builder.
 *
 * A NEXORA port of KYYDIW's zapo "Message Builder" API (MIT © 2026 Ripki Dwi
 * Putra / kyyinfinite, docs: github.com/kyyinfinite/kyyinfinite/message.md),
 * re-pointed at our Baileys fork instead of zapo-js:
 *
 *   await button(sock).body('Pick one').quick_reply('Ok', '.menu').send(jid)
 *   await legacyButton(sock).body('Old style').button('yes', 'Yes').send(jid)
 *   await listMessage(sock).title('Menu').section('Main', rows).send(jid)
 *   await airich(sock).text('# Hi').table([...]).code('js', '...').send(jid)
 *
 * The wire formats are the ones this repo already proved on device:
 *   button()       baileysBridge.sendNativeFlow  (interactiveMessage + nativeFlow)
 *   legacyButton() baileysBridge.sendButtonsCard (buttonsMessage, RESPONSE type)
 *   listMessage()  sock.sendMessage({ title, text, sections, buttonText })
 *   airich()       aiRichReply.sendAIRichReply   (richResponseMessage)
 *
 * .location({ latitude, longitude, name, address }) keeps the zapo semantics: a
 * location *header* on the interactive message, rendered above the body with
 * the buttons beneath it. That needs the raw `interactiveMessage` route
 * (baileysBridge.sendInteractive) because the fork's nativeFlow sugar only
 * accepts image/video headers, so a card with a location header is relayed
 * directly and its buttons converted to nativeFlow { name, params } form.
 *
 * Menu 19 (src/menu/types/galaxyMenu.js) carries techniques the plain nativeFlow
 * sugar cannot express. button() exposes them, and any card using one is relayed
 * as a raw interactiveMessage instead of going through the fork:
 *
 *   .messageParams({ limited_time_offer, bottom_sheet, tap_target_configuration })
 *                     → the "galaxy bar" + in-thread sheet + tap target
 *   .multiButtonUnlock()  → the two opener buttons (`has_multiple_buttons: true`)
 *                     that unlock a stack of more than three buttons
 *   .galaxy(cta, flowId)  → the WhatsApp-branded galaxy_message bar
 *   .raw(name, params)    → any other proto button family (cta_reminder,
 *                     request_contact_info, review_and_pay, catalog, …)
 *   .forwarded()          → isForwarded + forwardingScore + channel pill context
 *   .viewOnce()           → relay inside a viewOnceMessage envelope
 *   .jpegThumb(buffer)    → preview bytes on the header
 *
 * One deliberate difference from the zapo original: listMessage is rejected by
 * the server in groups (as the original docs warn) — use .single_select() there.
 */
import { baileysBridge } from '../core/baileysBridge.js';
import { sendAIRichReply, buildAIMarkdownMessage } from './aiRichReply.js';

const toBufferOrUrl = (thumb) => thumb; // passed straight through to the fork

/**
 * Declarative button -> nativeFlow { name, params } form, for the raw
 * interactiveMessage route (the fork does the same mapping internally, but
 * only on its own sugar path).
 */
function toNativeButtons(buttons = []) {
  return buttons.map((b) => {
    if (b.paramsJson !== undefined) {
      return { name: b.name, buttonParamsJson: b.paramsJson };
    }
    if (b.sections) {
      return {
        name: 'single_select',
        buttonParamsJson: JSON.stringify({
          title: b.text || 'Select',
          sections: b.sections,
          ...(b.icon ? { icon: b.icon } : {}),
          ...(b.has_multiple_buttons ? { has_multiple_buttons: true } : {}),
        }),
      };
    }
    if (b.url) {
      return {
        name: 'cta_url',
        buttonParamsJson: JSON.stringify({
          display_text: b.text,
          url: b.url,
          merchant_url: b.url,
          landing_page_url: b.url,
          webview_interaction: !!b.useWebview,
          payment_link_preview: false,
        }),
      };
    }
    if (b.copy !== undefined) {
      return { name: 'cta_copy', buttonParamsJson: JSON.stringify({ display_text: b.text, copy_code: b.copy }) };
    }
    if (b.call) {
      return { name: 'cta_call', buttonParamsJson: JSON.stringify({ display_text: b.text, phone_number: b.call }) };
    }
    if (b.sendLocation) {
      return { name: 'send_location', buttonParamsJson: JSON.stringify(b.sendLocation) };
    }
    return { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: b.text, id: b.id ?? b.text }) };
  });
}

class BaseBuilder {
  constructor(sock) { this._sock = sock; }
  use(sock) { this._sock = sock; return this; }
  build() { throw new Error('build() not implemented'); }
  _client(opts) {
    const sock = opts?.client || this._sock;
    if (!sock) throw new Error('messageBuilder: no client. Pass one to the builder or .send(jid, client).');
    return sock;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// button()  — interactiveMessage + nativeFlowMessage
// ─────────────────────────────────────────────────────────────────────────────
class ButtonBuilder extends BaseBuilder {
  constructor(sock) {
    super(sock);
    this._body = '';
    this._footer = undefined;
    this._title = undefined;
    this._buttons = [];
    this._image = undefined;
    this._offer = undefined;
    this._sheet = undefined;
    this._extra = [];
    this._location = undefined;
    this._params = undefined;
    this._viewOnce = false;
    this._forward = undefined;
    this._pill = false;
    this._jpegThumb = undefined;
  }

  body(text) { this._body = String(text ?? ''); return this; }
  footer(text) { this._footer = text ? String(text) : undefined; return this; }
  title(text) { this._title = text ? String(text) : undefined; return this; }
  thumb(media) { this._image = toBufferOrUrl(media); return this; }

  /**
   * Location header, the way the zapo builder does it: rendered above the body
   * with the buttons beneath. Kept out of the button list on purpose.
   * @param {{ latitude: number, longitude: number, name?: string, address?: string }} loc
   */
  location({ latitude, longitude, name, address } = {}) {
    this._location = {
      degreesLatitude: Number(latitude),
      degreesLongitude: Number(longitude),
      ...(name ? { name: String(name) } : {}),
      ...(address ? { address: String(address) } : {}),
    };
    return this;
  }

  /** Explicit `send_location` button, when a header is not what you want. */
  locationButton(text = '📍 Send location', loc = {}) {
    this._extra.push({
      text,
      sendLocation: {
        degreesLatitude: Number(loc.latitude),
        degreesLongitude: Number(loc.longitude),
        ...(loc.name ? { name: String(loc.name) } : {}),
        ...(loc.address ? { address: String(loc.address) } : {}),
      },
    });
    return this;
  }

  quick_reply(text, id) { this._buttons.push({ text, id: id ?? text }); return this; }
  cta_url(text, url, { webview = false } = {}) { this._buttons.push({ text, url, useWebview: webview }); return this; }
  cta_copy(text, code) { this._buttons.push({ text, copy: code }); return this; }
  cta_call(text, phone) { this._buttons.push({ text, call: String(phone) }); return this; }

  /**
   * List picker. In groups use this instead of listMessage().
   * @param {string} title
   * @param {Array<{ title: string, rows: Array<{ id: string, title: string, description?: string }> }>} sections
   */
  single_select(title, sections = [], { icon, multi } = {}) {
    const normalized = sections.map((s, i) => ({
      title: s.title || `Section ${i + 1}`,
      ...(s.highlight_label || s.highlightLabel
        ? { highlight_label: s.highlight_label || s.highlightLabel }
        : {}),
      rows: (s.rows || []).map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description || '',
      })),
    }));
    this._buttons.push({
      text: title || 'Select',
      sections: normalized,
      ...(icon ? { icon } : {}),
      ...(multi ? { has_multiple_buttons: true } : {}),
    });
    return this;
  }

  bottom_sheet({ limit = 10, listTitle = 'Options', buttonTitle = 'View options' } = {}) {
    this._sheet = { limit, listTitle, buttonTitle };
    return this;
  }

  limited_time_offer({ text, url, copyCode, expiresIn } = {}) {
    this._offer = { text, url, copyCode, expiresIn };
    return this;
  }

  // ── menu-19 techniques ──────────────────────────────────────────────────
  /** Raw messageParamsJson: galaxy bar, bottom sheet, tap target, etc. */
  messageParams(params) { this._params = { ...(this._params || {}), ...params }; return this; }

  /** WhatsApp-branded galaxy_message bar (menu 19's decorative row). */
  galaxy(flowCta, flowId = '.x7') {
    this._buttons.push({
      name: 'galaxy_message',
      paramsJson: JSON.stringify({ flow_cta: flowCta, flow_message_version: '3', flow_id: flowId }),
    });
    return this;
  }

  /**
   * The opener pair menu 19 uses to unlock a stack beyond three buttons:
   * a single_select and a call_permission_request both flagged
   * `has_multiple_buttons: true`. Call it before the rest of the stack.
   */
  multiButtonUnlock() {
    this._buttons.push({ name: 'single_select', paramsJson: JSON.stringify({ has_multiple_buttons: true }) });
    this._buttons.push({
      name: 'call_permission_request',
      paramsJson: JSON.stringify({ has_multiple_buttons: true }),
    });
    return this;
  }

  /** Any other proto button family, passed through as { name, params }. */
  raw(name, params = {}) {
    this._buttons.push({ name, paramsJson: typeof params === 'string' ? params : JSON.stringify(params) });
    return this;
  }

  /** `.raw('request_contact_info')` shorthand. */
  requestContact() { return this.raw('request_contact_info', ''); }

  /** Forward attribution + optional channel pill, like every NEXORA menu. */
  forwarded({ score = 1, pill = true } = {}) { this._forward = { score }; this._pill = !!pill; return this; }

  /** Relay inside a viewOnceMessage envelope (menu 19's carrier). */
  viewOnce(on = true) { this._viewOnce = !!on; return this; }

  /** Preview bytes for the header (compressed JPEG — do not pass a full banner). */
  jpegThumb(buffer) { this._jpegThumb = buffer; return this; }

  build() {
    const buttons = [...this._buttons, ...this._extra];
    if (!buttons.length) throw new Error('button().build(): add at least one button');
    return {
      text: this._body,
      footer: this._footer,
      title: this._title,
      image: this._image,
      buttons,
      ...(this._offer
        ? {
            offerText: this._offer.text,
            offerUrl: this._offer.url,
            offerCode: this._offer.copyCode,
            offerExpiry: this._offer.expiresIn,
          }
        : {}),
      ...(this._sheet
        ? { optionText: this._sheet.buttonTitle, optionTitle: this._sheet.listTitle }
        : {}),
      ...(this._location ? { location: this._location } : {}),
    };
  }

  /** Anything the fork's nativeFlow sugar cannot express lands on the raw relay. */
  _needsRawRoute() {
    return !!(this._location || this._params || this._viewOnce || this._forward || this._jpegThumb);
  }

  /**
   * Compose and relay the interactiveMessage by hand — the same envelope menu 19
   * builds (contextInfo pill, messageParamsJson, viewOnce carrier, location
   * header, preview bytes).
   */
  async _relayRaw(sock, jid, opts = {}) {
    const { generateWAMessageFromContent, generateWAMessageContent } = await import('baileys');

    let header = { hasMediaAttachment: false };
    if (this._location) {
      header = { hasMediaAttachment: false, locationMessage: this._location };
    } else if (this._image) {
      try {
        const media = await generateWAMessageContent(
          { image: typeof this._image === 'string' ? { url: this._image } : this._image },
          { upload: sock.waUploadToServer }
        );
        header = { hasMediaAttachment: true, ...media };
      } catch {
        header = { hasMediaAttachment: false };
      }
    }
    if (this._title) header.title = this._title;
    if (this._jpegThumb) header.jpegThumbnail = this._jpegThumb;

    let contextInfo;
    if (this._forward) {
      contextInfo = { isForwarded: true, forwardingScore: this._forward.score };
      if (this._pill) {
        try {
          const { getChannelPill } = await import('./brand.js');
          const pill = getChannelPill();
          // our explicit score wins over the pill's default 1
          if (pill) contextInfo = { ...pill, ...contextInfo };
        } catch { /* pill is decorative */ }
      }
    }

    const interactiveMessage = {
      header,
      body: { text: this._body },
      footer: { text: this._footer || '' },
      ...(contextInfo ? { contextInfo } : {}),
      nativeFlowMessage: {
        ...(this._params ? { messageParamsJson: JSON.stringify(this._params) } : {}),
        buttons: toNativeButtons(this.build().buttons),
        messageVersion: 1,
      },
    };

    const content = this._viewOnce
      ? { viewOnceMessage: { message: { interactiveMessage } } }
      : { interactiveMessage };

    const generated = generateWAMessageFromContent(jid, content, {
      ...(sock.user?.id ? { userJid: sock.user.id } : {}),
      ...(opts.quoted ? { quoted: opts.quoted } : {}),
    });
    await sock.relayMessage(jid, generated.message, { messageId: generated.key.id });
    return generated;
  }

  async send(jid, arg) {
    const opts = arg && arg.client ? arg : (arg || {});
    const sock = this._client(arg?.client ? arg : null);
    const payload = this.build();

    if (this._needsRawRoute()) {
      return this._relayRaw(sock, jid, opts);
    }

    return baileysBridge.sendNativeFlow(sock, jid, payload, opts);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// legacyButton()  — buttonsMessage with RESPONSE buttons
// ─────────────────────────────────────────────────────────────────────────────
class LegacyButtonBuilder extends BaseBuilder {
  constructor(sock) {
    super(sock);
    this._body = '';
    this._footer = undefined;
    this._title = undefined;
    this._subtitle = undefined;
    this._thumb = undefined;
    this._buttons = [];
  }

  body(text) { this._body = String(text ?? ''); return this; }
  footer(text) { this._footer = text ? String(text) : undefined; return this; }
  title(text) { this._title = text ? String(text) : undefined; return this; }
  subtitle(text) { this._subtitle = text ? String(text) : undefined; return this; }
  thumb(media) { this._thumb = media; return this; }
  location(media) { this._thumb = media; return this; }

  /** @param {string} id sent back when tapped @param {string} text label */
  button(id, text) { this._buttons.push({ id, displayText: text, type: 1 }); return this; }

  build() {
    if (!this._buttons.length) throw new Error('legacyButton().build(): add at least one .button()');
    return {
      body: this._body,
      footer: this._footer,
      title: this._title,
      subtitle: this._subtitle,
      thumbnail: this._thumb,
      buttons: this._buttons,
    };
  }

  async send(jid, arg) {
    const opts = arg && arg.client ? arg : (arg || {});
    const sock = this._client(arg?.client ? arg : null);
    return baileysBridge.sendButtonsCard(sock, jid, this.build(), opts);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// listMessage()  — legacy listMessage (rejected by the server in groups)
// ─────────────────────────────────────────────────────────────────────────────
class ListMessageBuilder extends BaseBuilder {
  constructor(sock) {
    super(sock);
    this._title = '';
    this._body = '';
    this._footer = '';
    this._buttonText = 'Open list';
    this._sections = [];
  }

  title(text) { this._title = String(text ?? ''); return this; }
  body(text) { this._body = String(text ?? ''); return this; }
  footer(text) { this._footer = String(text ?? ''); return this; }
  buttonText(text) { this._buttonText = String(text ?? 'Open list'); return this; }

  /** @param {string} title @param {Array<{id:string,title:string,description?:string}>} rows */
  section(title, rows = []) {
    this._sections.push({
      title,
      rows: rows.map((r) => ({ id: r.id, title: r.title, description: r.description || '' })),
    });
    return this;
  }

  build() {
    if (!this._sections.length) throw new Error('listMessage().build(): add at least one .section()');
    return {
      title: this._title,
      text: this._body,
      footer: this._footer,
      buttonText: this._buttonText,
      sections: this._sections,
    };
  }

  async send(jid, arg) {
    const sock = this._client(arg?.client ? arg : null);
    const opts = arg && arg.client ? { ...arg } : (arg || {});
    delete opts.client;
    return sock.sendMessage(jid, this.build(), opts);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// airich()  — markdown, tables, code cards, suggestions (richResponseMessage)
// ─────────────────────────────────────────────────────────────────────────────
class AIRichBuilder extends BaseBuilder {
  constructor(sock) {
    super(sock);
    this._blocks = [];
    this._tips = [];
    this._suggest = [];
    this._footer = undefined;
    this._quoted = undefined;
    this._options = { twoStep: true };
  }

  text(text) { this._blocks.push(String(text ?? '')); return this; }

  code(language, code) {
    this._blocks.push('```' + (language || '') + '\n' + String(code ?? '') + '\n```');
    return this;
  }

  /** @param {string[][]} rows first row becomes the header */
  table(rows = []) {
    const clean = rows.filter((r) => Array.isArray(r) && r.length);
    if (!clean.length) return this;
    const width = Math.max(...clean.map((r) => r.length));
    const line = (cells) =>
      `| ${Array.from({ length: width }, (_, i) => String(cells[i] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`;
    const [head, ...body] = clean;
    this._blocks.push([line(head), `|${'---|'.repeat(width)}`, ...body.map(line)].join('\n'));
    return this;
  }

  metadata(text) { this._tips.push(String(text ?? '')); return this; }
  tip(text) { return this.metadata(text); }
  suggest(items = []) { this._suggest.push(...items.map(String)); return this; }
  footer(text) { this._footer = text ? String(text) : undefined; return this; }
  quote(message) { this._quoted = message; return this; }
  context() { return this; } // native-flow context is applied by the sender

  get markdown() { return this._blocks.join('\n\n'); }

  build() {
    if (!this._blocks.length) throw new Error('airich().build(): add some content first');
    return {
      markdown: this.markdown,
      tips: this._tips,
      suggest: this._suggest,
      footer: this._footer,
    };
  }

  /** Raw Baileys payload for the built content (no send). */
  buildPayload() {
    return buildAIMarkdownMessage(this._client(null), this.build());
  }

  async send(jid, arg) {
    const sock = this._client(arg?.client ? arg : null);
    const opts = arg && arg.client ? arg : (arg || {});
    const quoted = this._quoted || opts.quoted;
    return sendAIRichReply(sock, jid, quoted, this.build());
  }
}

export const button = (sock) => new ButtonBuilder(sock);
export const legacyButton = (sock) => new LegacyButtonBuilder(sock);
export const listMessage = (sock) => new ListMessageBuilder(sock);
export const airich = (sock) => new AIRichBuilder(sock);

export default { button, legacyButton, listMessage, airich };
