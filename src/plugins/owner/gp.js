import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { AIRich } from '../../lib/NIXCODE.js';
import brand from '../../../config/brand.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  countPluginsAvailable: "{count} Plugins Available",
  nexoraMd: "NEXORA MD",
  nexoraVerified: "{nexora} • Verified",
  pluginDirectoryTotalCount: `# Plugin Directory
> Total: {count} files
> Use {prefix}{command} <plugin> to inspect one file.`,
  usePrefixCommandPlugin: "Use {prefix}{command} <plugin> to view source.",
  description: "Browse plugins or inspect a plugin source file with an Airich card.",
  pluginDirectoryCountFiles: "PLUGIN DIRECTORY • {count} FILES",
  nameCountPlugins: "© {name} • {count} plugins",
  pluginNotFound: "PLUGIN NOT FOUND",
  name: "© {name}",
  pluginRequestedWasNot: "❌ Plugin **{requested}** was not found below src/plugins.",
  multipleMatches: "MULTIPLE MATCHES",
  requestedMatchesCountPlugins: "⚠️ **{requested}** matches {count} plugins. Use the full path:",
  pluginRelative: "PLUGIN • {relative}",
  nameBytes: "© {name} • {bytes} bytes",
  bytesLines: "{bytes} bytes • {lines} lines",
  nexoraflexOwnerTools: "NexoraFlex owner tools",
  fullSourceRelativeBytes: "Full source: {relative} ({bytes} bytes)",
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS_ROOT = path.resolve(__dirname, '..');
const MAX_PREVIEW = 2000;
const MAX_TABLE_ROWS = 50;

function listPluginFiles(dir = PLUGINS_ROOT, prefix = '') {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...listPluginFiles(absolute, relative));
    else if (entry.isFile() && entry.name.endsWith('.js')) result.push(relative);
  }
  return result.sort((a, b) => a.localeCompare(b));
}

function findByBasename(name) {
  const base = String(name || '').replace(/\.js$/, '');
  if (!base || base.includes('/') || base.includes('..')) return [];
  return listPluginFiles().filter((file) => file.replace(/\.js$/, '').split('/').pop() === base);
}

function pluginPath(name) {
  const clean = String(name || '').replace(/\\/g, '/').replace(/^\.\//, '');
  if (!clean || clean.includes('..') || clean.startsWith('/')) return null;
  const relative = clean.endsWith('.js') ? clean : `${clean}.js`;
  const target = path.resolve(PLUGINS_ROOT, relative);
  if (target.startsWith(`${PLUGINS_ROOT}${path.sep}`) && fs.existsSync(target)) {
    return { target, relative };
  }
  // Bare name (no folder): search every subfolder for a file with that name,
  // e.g. `.gp play` finds `download/play.js`.
  const matches = findByBasename(clean);
  if (matches.length === 1) {
    const match = matches[0];
    return { target: path.resolve(PLUGINS_ROOT, match), relative: match };
  }
  if (matches.length > 1) return { ambiguous: true, matches };
  return null;
}

function tableRows(files) {
  return files.slice(0, MAX_TABLE_ROWS).map((file, index) => {
    const category = file.split('/')[0] || 'root';
    return [String(index + 1), file.replace(/\.js$/, ''), category, 'Active'];
  });
}

function createBaseCard(sock, title, footer) {
  return new AIRich(sock)
    .setTitle(title)
    .setFooter(footer);
}

function addBrandSections(card, files, prefix, command) {
  const image = ASSET_URLS.thumbnail;
  if (image) card.addImage(image);
  card
    .addEntity({
      title: fill(TEXT.countPluginsAvailable, { count: files.length }),
      subtitle: brand.name || TEXT.nexoraMd,
      secondary: fill(TEXT.nexoraVerified, { nexora: brand.display?.creator || brand.creator || 'NEXORA' }),
      id: 'nexora',
      imageUrl: image,
    })
    .addText(fill(TEXT.pluginDirectoryTotalCount, { count: files.length, prefix: prefix, command: command }))
    .addTable([
      ['#', 'Plugin', 'Category', 'Status'],
      ...tableRows(files),
    ])
    .addSource([[
      image || '',
      'https://github.com/boyde1317-byte/nexoraflex',
      'NexoraFlex source',
    ]])
    .addSuggest(files.slice(0, 5).map((file) => `${prefix}${command} ${file.replace(/\.js$/, '')}`))
    .addTip(fill(TEXT.usePrefixCommandPlugin, { prefix: prefix, command: command }));
  return card;
}

export default {
  name: 'gp',
  aliases: ['getplugin', 'plugininfo'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const command = 'gp';
    const files = listPluginFiles();
    const requested = args.join('/').trim();

    if (!requested) {
      const card = addBrandSections(
        createBaseCard(sock, fill(TEXT.pluginDirectoryCountFiles, { count: files.length }), fill(TEXT.nameCountPlugins, { name: brand.name || 'NEXORA MD', count: files.length })),
        files,
        p,
        command,
      );
      return card.send(m.from, { quoted: m });
    }

    const found = pluginPath(requested);
    if (!found) {
      const card = createBaseCard(sock, TEXT.pluginNotFound, fill(TEXT.name, { name: brand.name || 'NEXORA MD' }))
        .addText(fill(TEXT.pluginRequestedWasNot, { requested: requested }))
        .addTable([
          ['#', 'Plugin', 'Status'],
          ...tableRows(files.slice(0, 30)).map(([n, file]) => [n, file, 'Available']),
        ])
        .addSuggest(files.slice(0, 5).map((file) => `${p}${command} ${file.replace(/\.js$/, '')}`));
      return card.send(m.from, { quoted: m });
    }

    if (found.ambiguous) {
      const card = createBaseCard(sock, TEXT.multipleMatches, fill(TEXT.name, { name: brand.name || 'NEXORA MD' }))
        .addText(fill(TEXT.requestedMatchesCountPlugins, { requested: requested, count: found.matches.length }))
        .addTable([
          ['#', 'Plugin', 'Status'],
          ...found.matches.map((file, i) => [String(i + 1), file.replace(/\.js$/, ''), 'Available']),
        ])
        .addSuggest(found.matches.map((file) => `${p}${command} ${file.replace(/\.js$/, '')}`));
      return card.send(m.from, { quoted: m });
    }

    const source = fs.readFileSync(found.target, 'utf8');
    const lines = source.split('\n').length;
    const bytes = Buffer.byteLength(source, 'utf8');
    const preview = source.slice(0, MAX_PREVIEW);
    const card = createBaseCard(sock, fill(TEXT.pluginRelative, { relative: found.relative }), fill(TEXT.nameBytes, { name: brand.name || 'NEXORA MD', bytes: bytes }))
      .addEntity({
        title: found.relative,
        subtitle: fill(TEXT.bytesLines, { bytes: bytes, lines: lines }),
        secondary: TEXT.nexoraflexOwnerTools,
        id: 'nexora',
        imageUrl: ASSET_URLS.thumbnail,
      })
      .addTable([
        ['Property', 'Value'],
        ['File', found.relative],
        ['Size', `${bytes} bytes`],
        ['Lines', String(lines)],
        ['Status', 'Active'],
      ])
      .addCode('javascript', `${preview}${source.length > MAX_PREVIEW ? '\n// … preview truncated; full source attached below' : ''}`)
      .addSource([[
        ASSET_URLS.thumbnail || '',
        'https://github.com/boyde1317-byte/nexoraflex',
        'NexoraFlex source',
      ]])
      .addSuggest([`${p}${command} ${found.relative.replace(/\.js$/, '')}`]);

    await card.send(m.from, { quoted: m });
    if (source.length > MAX_PREVIEW) {
      await sock.sendMessage(m.from, {
        document: Buffer.from(source),
        mimetype: 'text/javascript',
        fileName: path.basename(found.target),
        caption: fill(TEXT.fullSourceRelativeBytes, { relative: found.relative, bytes: bytes }),
      }, { quoted: m });
    }
  },
};
