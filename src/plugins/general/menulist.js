import { menuManager } from '../../menu/manager.js';
import { scanCapabilities } from '../../core/baileysScanner.js';
import { selectMenu } from '../../lib/interactiveKit.js';
import { toSmallcaps } from '../../lib/smallcaps.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import { buildEnrichedContextInfo } from '../../lib/enrichContext.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Lists all available menu presentation styles — tap to switch instantly.',
  title: 'Available Menu Styles',
  active: 'Active',
  defaultStyle: 'zapoMenu',
  total: 'Total',
  compatible: 'Compatible',
  tapHint: 'Tap a style below to switch instantly',
  header: '✦ {title} ✦\n\n{activeLabel}: *{active}* 👑\n{totalLabel}: *{total}* styles\n{compatibleLabel}: 🟢 {native}  🟠 {gated}  🟡 {fallback}\n\n{tapHint}:',
  picker: 'Menu Style Picker',
  footer: '{botName} • {picker}',
  fullySupported: 'Fully Supported',
  accountGated: 'Account-Gated',
  fallbackMode: 'Fallback Mode',
  sectionNative: '{label} (🟢 {count})',
  sectionGated: '{label} (🟠 {count})',
  sectionFallback: '{label} (🟡 {count})',
  rowTitle: '{crown}{id}. {name}',
  rowMissing: '{description} — missing: {missing}',
  chooseStyle: 'Choose Style',
  chooseButton: '🎨 {label}',
  viewActive: 'View Active Menu',
  viewActiveButton: '👑 {label}',
  systemStats: 'System Stats',
  statsButton: '🤖 {label}',
  activeLine: '{label}: *{active}* 👑',
  stylesWord: 'styles',
  totalLine: '{label}: *{total}* {styles}',
  setStyle: 'Set your style with',
  setStyleLine: '{label} `{prefix}setmenu <id_or_name>`',
  styleLine: '{icon} *{id}. {name}*{activeTag}',
  descLine: '  ↳ {description}',
  missing: 'missing',
  fallbackLine: '  ↳ ⚠️ *{label}* — {missingLabel}: {missing}',
  gatedNote: 'may need verified business account',
  gatedLine: '  ↳ 🟠 *{label}* — {note}',
  supportedLine: '  ↳ ✅ {label}',
  native: 'Native',
  fallback: 'Fallback',
  legend: '🟢 {native}  🟠 {gated}  🟡 {fallback}',
  tapPicker: 'Tap the style picker above to switch instantly,',
  orUse: 'or use',
  tapLine: '{tap} {orUse} `{prefix}setmenu <id>`',
};

export default {
  name: 'menulist',
  aliases: ['styles', 'menus'],
  category: 'general',
  description: TEXT.description,
  cooldown: 2000,
  execute: async ({ sock, m, prefix }) => {
    const p = prefix || '.';

    const caps = scanCapabilities(sock);

    const styles      = menuManager.getRegisteredMenus();
    const activeStyle = menuManager.getActiveMenu();

    const styleInfo = styles.map(style => {
      const isActive = activeStyle && activeStyle.id === style.id;
      const missing = (style.supportedMessages || []).filter(
        msgType => caps[msgType] === false
      );
      const warned = (style.supportedMessages || []).filter(msgType =>
        msgType === 'requestPaymentMessage' || msgType === 'eventMessage'
      );
      const isIncompat = missing.length > 0;
      const hasWarning = warned.length > 0 && !isIncompat;
      const icon   = isIncompat ? '🟡' : hasWarning ? '🟠' : '🟢';
      const status = isIncompat ? 'fallback' : hasWarning ? 'gated' : 'native';
      return { style, isActive, isIncompat, hasWarning, icon, status, missing };
    });

    const totalNative  = styleInfo.filter(s => s.status === 'native').length;
    const totalGated   = styleInfo.filter(s => s.status === 'gated').length;
    const totalFallback = styleInfo.filter(s => s.status === 'fallback').length;

    const headerText = fill(TEXT.header, {
      title: toSmallcaps(TEXT.title), activeLabel: toSmallcaps(TEXT.active),
      active: toSmallcaps(activeStyle?.name || TEXT.defaultStyle),
      totalLabel: toSmallcaps(TEXT.total), total: styles.length,
      compatibleLabel: toSmallcaps(TEXT.compatible),
      native: totalNative, gated: totalGated, fallback: totalFallback,
      tapHint: toSmallcaps(TEXT.tapHint),
    });

    const footerText = fill(TEXT.footer, { botName: toSmallcaps(brand.name), picker: toSmallcaps(TEXT.picker) });

    const sections = [
      {
        title: fill(TEXT.sectionNative, { label: toSmallcaps(TEXT.fullySupported), count: totalNative }),
        rows: styleInfo
          .filter(s => s.status === 'native')
          .map(s => ({
            id:          `${p}setmenu ${s.style.id}`,
            title: fill(TEXT.rowTitle, { crown: s.isActive ? '👑 ' : '', id: s.style.id, name: toSmallcaps(s.style.name) }),
            description: toSmallcaps(s.style.description),
          })),
      },
      {
        title: fill(TEXT.sectionGated, { label: toSmallcaps(TEXT.accountGated), count: totalGated }),
        rows: styleInfo
          .filter(s => s.status === 'gated')
          .map(s => ({
            id:          `${p}setmenu ${s.style.id}`,
            title: fill(TEXT.rowTitle, { crown: s.isActive ? '👑 ' : '', id: s.style.id, name: toSmallcaps(s.style.name) }),
            description: toSmallcaps(s.style.description),
          })),
      },
      {
        title: fill(TEXT.sectionFallback, { label: toSmallcaps(TEXT.fallbackMode), count: totalFallback }),
        rows: styleInfo
          .filter(s => s.status === 'fallback')
          .map(s => ({
            id:          `${p}setmenu ${s.style.id}`,
            title: fill(TEXT.rowTitle, { crown: s.isActive ? '👑 ' : '', id: s.style.id, name: toSmallcaps(s.style.name) }),
            description: fill(TEXT.rowMissing, { description: toSmallcaps(s.style.description), missing: s.missing.join(', ') }),
          })),
      },
    ].filter(section => section.rows.length > 0);

    try {
      return await selectMenu(sock, m.from, {
        text:   headerText,
        footer: footerText,
      }, fill(TEXT.chooseButton, { label: toSmallcaps(TEXT.chooseStyle) }), sections, [
        { kind: 'action', label: fill(TEXT.viewActiveButton, { label: toSmallcaps(TEXT.viewActive) }), cmd: `${p}menu` },
        { kind: 'action', label: fill(TEXT.statsButton, { label: toSmallcaps(TEXT.systemStats) }), cmd: `${p}menu aiDynamic` },
      ], { quoted: m });
    } catch (err) {
      console.warn('[menulist] Interactive selectMenu failed, falling back to text:', err.message);
    }

    const lines = [
      fill(TEXT.activeLine, { label: toSmallcaps(TEXT.active), active: toSmallcaps(activeStyle?.name || TEXT.defaultStyle) }),
      fill(TEXT.totalLine, { label: toSmallcaps(TEXT.total), total: styles.length, styles: toSmallcaps(TEXT.stylesWord) }),
      '',
      fill(TEXT.setStyleLine, { label: toSmallcaps(TEXT.setStyle), prefix: p }),
      '',
    ];

    for (const info of styleInfo) {
      const { style, isActive, isIncompat, hasWarning, icon, missing } = info;
      const activeTag = isActive ? ' 👑' : '';

      lines.push(fill(TEXT.styleLine, { icon, id: style.id, name: toSmallcaps(style.name), activeTag }));
      lines.push(fill(TEXT.descLine, { description: toSmallcaps(style.description) }));

      if (isIncompat) {
        lines.push(fill(TEXT.fallbackLine, { label: toSmallcaps(TEXT.fallbackMode), missingLabel: toSmallcaps(TEXT.missing), missing: missing.join(', ') }));
      } else if (hasWarning) {
        lines.push(fill(TEXT.gatedLine, { label: toSmallcaps(TEXT.accountGated), note: toSmallcaps(TEXT.gatedNote) }));
      } else {
        lines.push(fill(TEXT.supportedLine, { label: toSmallcaps(TEXT.fullySupported) }));
      }

      lines.push('');
    }

    lines.push(fill(TEXT.legend, { native: toSmallcaps(TEXT.native), gated: toSmallcaps(TEXT.accountGated), fallback: toSmallcaps(TEXT.fallback) }));
    lines.push('');
    lines.push(fill(TEXT.tapLine, { tap: toSmallcaps(TEXT.tapPicker), orUse: toSmallcaps(TEXT.orUse), prefix: p }));

    const text = asciiBuilder.box(TEXT.title, lines);

    await m.reply(text, { contextInfo: buildEnrichedContextInfo() });
  },
};
