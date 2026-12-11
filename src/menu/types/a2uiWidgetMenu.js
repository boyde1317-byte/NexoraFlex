/**
 * a2uiWidgetMenu.js — menu 8, the A2UI widget card (ALYA BOT's level-card shape).
 *
 * What makes this different from the other a2ui styles: the surface is ONE
 * `createSurface` message with its components inline, handed to
 * `interactiveMessage.bloksWidget` as `type: 'im_a2ui'`. A surface split across
 * createSurface + updateComponents paints blank on a client that only reads
 * createSurface — which is the blank card we kept hitting. ALYA BOT ships the
 * inline form and it renders, so this style reproduces that shape:
 *
 *   interactiveMessage {
 *     header: { title: '', hasMediaAttachment: false }
 *     body:   { text: <zero-width space, house style> }
 *     footer: { text: <copy> }
 *     nativeFlowMessage: {}
 *     bloksWidget: { uuid, type: 'im_a2ui', data: JSON, fallback: text }
 *   }
 *
 * Pick it with `.setmenu 8`. If the card comes up blank on an account that is
 * not on the A2UI rollout, the `fallback` text is a readable menu on its own:
 * brand line, counts, one row per category, and the drill-in hints.
 */
import crypto from 'crypto';
import { generateWAMessageFromContent } from 'baileys';
import brand from '../../../config/brand.js';
import { buildA2ui, A2UI_WIDGET_TYPE } from '../../lib/a2uiKit.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { DIM_BODY, greyCopy } from '../../lib/dimCard.js';

const displayName = (name) => (name === brand.name && brand.display?.name ? brand.display.name : name);

const CHANNEL_URL = 'https://whatsapp.com/channel/0029Vb7eSHf42Dcmdd3XA326';

/** The component tree for the surface. Pure — no socket, no menu data mutation. */
export function buildWidgetComponents(menuData = {}) {
  const p = menuData.prefix || '.';
  const name = displayName(menuData.botName || brand.name || 'NEXORA MD');
  const total = menuData.totalCommands ?? '—';
  const cats = Object.keys(menuData.categories || {});

  const info = [
    `Commands : ${total}`,
    `Categories : ${cats.length}`,
    `Uptime : ${menuData.uptime || '—'}`,
    `Prefix : ${p}`,
  ].join('\n');

  const components = [
    { id: 'root', component: 'Column', justify: 'center', align: 'center', children: ['img', 'lv', 'nm', 'div1', 'info', 'div2', 'btn', 'ft'] },
    ...(ASSET_URLS?.menuBanner
      ? [{ id: 'img', component: 'Image', url: ASSET_URLS.menuBanner, variant: 'header', fit: 'cover' }]
      : []),
    { id: 'lv', component: 'Text', text: `${name}`, variant: 'h1' },
    { id: 'nm', component: 'Text', text: `${total} commands • ${cats.length} categories`, variant: 'caption' },
    { id: 'div1', component: 'Divider', axis: 'horizontal' },
    { id: 'info', component: 'Text', text: info, variant: 'body' },
    { id: 'div2', component: 'Divider', axis: 'horizontal' },
    { id: 'btn', component: 'Button', child: 'btnTxt', variant: 'primary', action: { call: 'openUrl', args: { url: CHANNEL_URL } } },
    { id: 'btnTxt', component: 'Text', text: 'Official Channel', variant: 'body' },
    { id: 'ft', component: 'Text', text: `Send ${p}help <category> to drill in`, variant: 'caption' },
  ];

  // Drop dangling children when the banner is not configured.
  const ids = new Set(components.map((c) => c.id));
  components[0].children = components[0].children.filter((id) => ids.has(id));
  return components;
}

/**
 * The validated inline surface, or null when the tree does not pass the
 * catalog check (a surface that would paint nothing is never sent).
 */
export function buildWidgetSurface(menuData = {}) {
  const built = buildA2ui({
    uuid: crypto.randomUUID(),
    shape: 'inline',
    // A plain surface id, not the fork's 'starcore-widget=' namespace: the card
    // that renders in the wild uses a bare id.
    surfaceId: 'nexora-menu',
    components: buildWidgetComponents(menuData),
  });
  if (!built.ok) {
    console.warn('[a2uiWidgetMenu] surface rejected, falling back to text:', built.errors.join('; '));
    return null;
  }
  return built.surface;
}

/** Readable text card: the widget fallback, and the whole card when a2ui is off. */
export function widgetFallbackText(menuData = {}) {
  const p = menuData.prefix || '.';
  const name = displayName(menuData.botName || brand.name || 'NEXORA MD');
  const ranked = Object.keys(menuData.categories || {})
    .sort((a, b) => (menuData.categories[b]?.length || 0) - (menuData.categories[a]?.length || 0));

  return [
    `✦ ${name} ✦`,
    `${menuData.totalCommands ?? '—'} commands • ${ranked.length} categories • prefix ${p}`,
    '',
    ...ranked.slice(0, 12).map((cat, i) => `${String(i + 1).padStart(2, '0')} · ${cat.toUpperCase()} · ${menuData.categories[cat].length}`),
    ...(ranked.length > 12 ? [`… +${ranked.length - 12} more`] : []),
    '',
    `Send ${p}help <category> to open one`,
    `${p}menulist for the other menu styles`,
  ].join('\n').slice(0, 1400);
}

const renderer = async ({ sock, m, menuData }) => {
  const p = menuData.prefix || '.';
  const name = displayName(menuData.botName || brand.name || 'NEXORA MD');
  const fallback = widgetFallbackText(menuData);
  const surface = buildWidgetSurface(menuData);

  // No surface means the tree was rejected: send the readable card instead of a
  // widget the device would silently drop.
  if (!surface) {
    await m.reply(fallback);
    return true;
  }

  const interactiveMessage = {
    header: { title: '', hasMediaAttachment: false },
    // House style: the copy rides in the footer (small, grey), the body keeps a
    // single zero-width space so the bubble stays that size.
    body: { text: DIM_BODY },
    footer: { text: greyCopy(name, `Send ${p}help <category> to drill in`).footer },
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
  description: 'A2UI widget card — one inline createSurface inside bloksWidget (ALYA BOT shape)',
  supportedMessages: ['interactiveMessage'],
  renderer,
};

export default a2uiWidgetMenu;
