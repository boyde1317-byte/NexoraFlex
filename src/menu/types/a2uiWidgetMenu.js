// Menu 8 (a2uiWidget): ONE inline createSurface in bloksWidget — a split
// surface paints blank. Wording only here: ids, children, variants and the
// text fallback shape stay as they are.
import crypto from 'crypto';
import { generateWAMessageFromContent } from 'baileys';
import brand from '../../../config/brand.js';
import { buildA2ui, A2UI_WIDGET_TYPE } from '../../lib/a2uiKit.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { DIM_BODY, greyCopy } from '../../lib/galaxyBar.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'A2UI widget card — one inline createSurface inside bloksWidget (ALYA BOT shape)',
  counts: '{commands} commands • {categories} categories',
  drillIn: 'Send {prefix}help <category> to drill in',
  fallbackCounts: '{commands} commands • {categories} categories • prefix {prefix}',
  more: '… +{count} more',
  openOne: 'Send {prefix}help <category> to open one',
  otherStyles: '{prefix}menulist for the other menu styles',
};

const displayName = (name) => (name === brand.name && brand.display?.name ? brand.display.name : name);

const CHANNEL_URL = 'https://whatsapp.com/channel/0029Vb7eSHf42Dcmdd3XA326';

// Pure component tree: no socket, no menu data mutation.
export function buildWidgetComponents(menuData = {}) {
  const p = menuData.prefix || '.';
  const name = displayName(menuData.botName || brand.name);
  const total = menuData.totalCommands ?? '—';
  const cats = Object.keys(menuData.categories || {});

  const info = [
    `${strings.menu.commands} : ${total}`,
    `${strings.menu.categories} : ${cats.length}`,
    `${strings.menu.uptime} : ${menuData.uptime || '—'}`,
    `${strings.menu.prefix} : ${p}`,
  ].join('\n');

  const components = [
    { id: 'root', component: 'Column', justify: 'center', align: 'center', children: ['img', 'lv', 'nm', 'div1', 'info', 'div2', 'btn', 'ft'] },
    ...(ASSET_URLS?.menuBanner
      ? [{ id: 'img', component: 'Image', url: ASSET_URLS.menuBanner, variant: 'header', fit: 'cover' }]
      : []),
    { id: 'lv', component: 'Text', text: `${name}`, variant: 'h1' },
    { id: 'nm', component: 'Text', text: fill(TEXT.counts, { commands: total, categories: cats.length }), variant: 'caption' },
    { id: 'div1', component: 'Divider', axis: 'horizontal' },
    { id: 'info', component: 'Text', text: info, variant: 'body' },
    { id: 'div2', component: 'Divider', axis: 'horizontal' },
    { id: 'btn', component: 'Button', child: 'btnTxt', variant: 'primary', action: { call: 'openUrl', args: { url: CHANNEL_URL } } },
    { id: 'btnTxt', component: 'Text', text: strings.menu.officialChannel, variant: 'body' },
    { id: 'ft', component: 'Text', text: fill(TEXT.drillIn, { prefix: p }), variant: 'caption' },
  ];

  // Drop dangling children when the banner is not configured.
  const ids = new Set(components.map((c) => c.id));
  components[0].children = components[0].children.filter((id) => ids.has(id));
  return components;
}

// Null when the tree fails the catalog check (never send a blank card).
export function buildWidgetSurface(menuData = {}) {
  const built = buildA2ui({
    uuid: crypto.randomUUID(),
    shape: 'inline',
    // Bare surface id: the card that renders in the wild uses one.
    surfaceId: 'nexora-menu',
    components: buildWidgetComponents(menuData),
  });
  if (!built.ok) {
    console.warn('[a2uiWidgetMenu] surface rejected, falling back to text:', built.errors.join('; '));
    return null;
  }
  return built.surface;
}

// Readable text card: widget fallback, and the whole card when a2ui is off.
export function widgetFallbackText(menuData = {}) {
  const p = menuData.prefix || '.';
  const name = displayName(menuData.botName || brand.name);
  const ranked = Object.keys(menuData.categories || {})
    .sort((a, b) => (menuData.categories[b]?.length || 0) - (menuData.categories[a]?.length || 0));

  return [
    `✦ ${name} ✦`,
    fill(TEXT.fallbackCounts, { commands: menuData.totalCommands ?? '—', categories: ranked.length, prefix: p }),
    '',
    ...ranked.slice(0, 12).map((cat, i) => `${String(i + 1).padStart(2, '0')} · ${cat.toUpperCase()} · ${menuData.categories[cat].length}`),
    ...(ranked.length > 12 ? [fill(TEXT.more, { count: ranked.length - 12 })] : []),
    '',
    fill(TEXT.openOne, { prefix: p }),
    fill(TEXT.otherStyles, { prefix: p }),
  ].join('\n').slice(0, 1400);
}

const renderer = async ({ sock, m, menuData }) => {
  const p = menuData.prefix || '.';
  const name = displayName(menuData.botName || brand.name);
  const fallback = widgetFallbackText(menuData);
  const surface = buildWidgetSurface(menuData);

  // Rejected tree: send the readable card, not a dropped widget.
  if (!surface) {
    await m.reply(fallback);
    return true;
  }

  const interactiveMessage = {
    header: { title: '', hasMediaAttachment: false },
    // Copy rides in the grey footer; body keeps the zero-width space.
    body: { text: DIM_BODY },
    footer: { text: greyCopy(name, fill(TEXT.drillIn, { prefix: p })).footer },
    nativeFlowMessage: {},
    bloksWidget: {
      uuid: surface.createSurface.surfaceId,
      type: A2UI_WIDGET_TYPE,
      data: JSON.stringify(surface),
      fallback,
    },
  };

  const generated = generateWAMessageFromContent(
    m.from,
    {
      messageContextInfo: { messageSecret: crypto.randomBytes(32), deviceListMetadata: {}, deviceListMetadataVersion: 2 },
      interactiveMessage,
    },
    { userJid: sock.user?.id || '0@s.whatsapp.net' },
  );

  await sock.relayMessage(m.from, generated.message, { messageId: generated.key.id });
  return true;
};

export const a2uiWidgetMenu = {
  id: 8,
  name: 'a2uiWidget',
  description: TEXT.description,
  supportedMessages: ['interactiveMessage'],
  renderer,
};

export default a2uiWidgetMenu;
