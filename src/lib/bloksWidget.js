import crypto from 'node:crypto';

// bloksWidget (A2UI v0.9) helper — build surfaces in any form and attach
// them to an interactiveMessage, or send a full card in one call.
//
//   import { bloks, sendBloksCard } from '../lib/bloksWidget.js';
//   const widget = bloks.surface([
//     bloks.card(bloks.text('hello')),
//     bloks.card(bloks.text('world')),
//   ]);
//   await sendBloksCard(sock, jid, { widget, buttons, headerImage, quoted });

let seq = 0;
const uid = (p) => `${p}_${++seq}`;

export const bloks = {
  text(text, variant = 'body') {
    return { id: uid('text'), component: 'Text', text: String(text), variant };
  },
  card(child) {
    const kids = Array.isArray(child) ? child : [child];
    const inner = kids.length === 1 ? kids[0] : { id: uid('col'), component: 'Column', children: kids.map(k => k.id), _kids: kids };
    return { id: uid('card'), component: 'Card', child: inner.id, _kids: [inner] };
  },
  column(children) {
    return { id: uid('col'), component: 'Column', children: children.map(c => c.id), _kids: children };
  },
  row(children) {
    return { id: uid('row'), component: 'Row', children: children.map(c => c.id), _kids: children };
  },
  image(url, variant = 'mediumFeature', fit = 'cover') {
    return { id: uid('img'), component: 'Image', url, variant, fit };
  },
  icon(name) { return { id: uid('icon'), component: 'Icon', name }; },
  video(url) { return { id: uid('vid'), component: 'Video', url }; },
  audio(url, description = '') { return { id: uid('aud'), component: 'AudioPlayer', url, description }; },
  divider(axis = 'horizontal') { return { id: uid('div'), component: 'Divider', axis }; },
  button(label, action, variant = 'primary') {
    const child = bloks.text(label);
    return { id: uid('btn'), component: 'Button', child: child.id, variant, action, _kids: [child] };
  },
  textField(label, value = '', variant = 'shortText') {
    return { id: uid('field'), component: 'TextField', label, value, variant };
  },
  checkBox(label, value = false) { return { id: uid('chk'), component: 'CheckBox', label, value }; },
  choicePicker(label, options, value = []) {
    return { id: uid('choice'), component: 'ChoicePicker', label, options, value };
  },
  slider(label, min = 0, max = 100, value = 50) {
    return { id: uid('slider'), component: 'Slider', label, min, max, value };
  },
  dateTime(label, value = '') {
    return { id: uid('dt'), component: 'DateTimeInput', label, value, enableDate: true, enableTime: true };
  },
  list(children, direction = 'vertical') {
    return { id: uid('list'), component: 'List', children: children.map(c => c.id), direction, _kids: children };
  },
  tabs(tabs) {
    // tabs: [{ title, child }]
    const kids = tabs.map(t => t.child);
    return { id: uid('tabs'), component: 'Tabs',
      tabs: tabs.map(t => ({ title: t.title, child: t.child.id })), _kids: kids };
  },
  modal(triggerLabel, content) {
    const trigger = bloks.button(triggerLabel, { event: { name: 'open' } });
    return { id: uid('modal'), component: 'Modal', trigger: trigger.id, content: content.id, _kids: [trigger, content] };
  },

  // Raw component escape hatch: bloks.raw('Button', { label: 'Tap' })
  raw(component, props = {}) {
    return { id: uid(component.toLowerCase()), component, ...props };
  },

  // components: array of bloks.* nodes (nested via _kids). Returns the
  // bloksWidget object to drop into interactiveMessage.
  surface(components, { fallback } = {}) {
    const uuid = crypto.randomUUID();
    const flat = [];
    const walk = (node) => {
      const { _kids, ...rest } = node;
      flat.push(rest);
      (_kids || []).forEach(walk);
    };
    const root = { id: 'root', component: 'Column', children: components.map(c => c.id) };
    flat.push(root);
    components.forEach(walk);
    const data = JSON.stringify({
      version: 'v0.9',
      createSurface: {
        surfaceId: `starcore-widget=${uuid}`,
        catalogId: 'https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json',
        components: flat,
      },
    });
    const texts = [];
    const collect = (n) => {
      if (n.component === 'Text') texts.push(n.variant === 'h1' ? `*${n.text}*` : n.text);
      else if (n.component === 'CheckBox') texts.push(`${n.value ? '☑' : '☐'} ${n.label}`);
      else if (n.component === 'Slider') texts.push(`• ${n.label}: ${n.value}`);
      else if (n.component === 'ChoicePicker') texts.push(`• ${n.label}: ${(n.options || []).map(o => o.label).join(' / ')}`);
      else if (n.label) texts.push(`• ${n.label}`);
      else if (n.description) texts.push(`• ${n.description}`);
      (n._kids || []).forEach(collect);
    };
    components.forEach(collect);
    return { uuid, data, type: 'im_a2ui', fallback: fallback ?? [...new Set(texts)].join('\n') };
  },
};

export const BIZ_NATIVE_FLOW_NODE = {
  tag: 'biz', attrs: {},
  content: [{ tag: 'interactive', attrs: { type: 'native_flow', v: '1' },
    content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }] }],
};

// buttons: raw nativeFlow buttons [{ name, buttonParamsJson }]
// headerImage: prepared imageMessage object (from prepareWAMessageMedia)
// bottomSheet: { listTitle, buttonTitle, limit } optional
export async function sendBloksCard(sock, jid, {
  widget, buttons = [], headerImage = null, body = null, footer = null,
  bottomSheet = null, quoted = null,
} = {}) {
  const interactiveMessage = {
    ...(headerImage ? { header: { imageMessage: headerImage, hasMediaAttachment: true } } : {}),
    ...(body ? { body: { text: body } } : {}),
    ...(footer ? { footer: { text: footer } } : {}),
    nativeFlowMessage: {
      buttons,
      ...(bottomSheet ? {
        messageParamsJson: JSON.stringify({
          bottom_sheet: {
            in_thread_buttons_limit: bottomSheet.limit ?? 2,
            divider_indices: [1, 2, 3, 999],
            list_title: bottomSheet.listTitle || '',
            button_title: bottomSheet.buttonTitle || 'Menu',
          },
        }),
      } : {}),
      messageVersion: 1,
    },
    bloksWidget: widget,
    ...(quoted ? { contextInfo: {
      stanzaId: quoted.key?.id,
      participant: quoted.key?.participant || quoted.key?.remoteJid,
      quotedMessage: quoted.message || { conversation: '' },
    } } : {}),
  };
  return sock.relayMessage(jid, {
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      messageSecret: crypto.randomBytes(32).toString('base64'),
    },
    interactiveMessage,
  }, { additionalNodes: [BIZ_NATIVE_FLOW_NODE] });
}
