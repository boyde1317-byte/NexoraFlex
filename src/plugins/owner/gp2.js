import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { AIRich } from '../../lib/NIXCODE.js';
import brand from '../../../config/brand.js';
import { ASSET_URLS } from '../../assets/assetUrls.js';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  code: "`{code}`",
  description: "Browse plugins, or send a plugin’s full source in-chat with a copy button (owner only).",
  pluginListCountFiles: "PLUGIN LIST - {count} FILES",
  botNameDeveloperMoonson: "{botName} - Developer @moonson3 - {count} plugins",
  countPluginsAvailable: "{count} Plugins Available",
  ownerBotName: "Owner of {botName}",
  moonsonVerified: "@moonson3 • Verified",
  fullPluginListTotal: `FULL PLUGIN LIST
Total: {count} files
Developer: @moonson3
Bot: {botName}`,
  typePrefixCommandPlugin: "Type {prefix}{command} plugin_name to view the code - {botName}",
  notFound: "NOT FOUND",
  botNameMoonson: "{botName} - @moonson3",
  requestedNotFound: "{requested} - Not Found",
  pluginDoesNotExist: "Plugin does not exist",
  pluginRequestedNotFound: `Plugin {requested} not found
Check the list with {prefix}{command}`,
  multipleMatches: "MULTIPLE MATCHES",
  requestedCountMatches: "{requested} - {count} matches",
  useFullPath: "Use the full path",
  pluginRequestedMatchesCount: `Plugin {requested} matches {count} files
Use the full path:`,
  pluginRelative: "PLUGIN: {relative}",
  botNameMoonsonSize: "{botName} - @moonson3 - {size} chars",
  sizeCharsLines: "{size} chars - {lines} lines",
  developerMoonson: "Developer @moonson3",
  fullCodeSentNext: "The full code is sent in the next message with the copy button on top.",
  codeRelative: "CODE: {relative}",
  botNameRelativeSize: "{botName} - {relative} - {size} chars",
  error: "Error: {error}",
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS_ROOT = path.resolve(__dirname, '..');
const MAX_TABLE_ROWS = 50;
const OWNER_NUMBER = '233554213856';
// Fallback avatar for the owner entity card — only used when WhatsApp
// cannot return the owner's profile picture. Carried over from the LUNA
// original (the previous owner's catbox link); swap it for a NEXORA asset
// if it ever shows the wrong face.
const DEV_PP_FALLBACK = 'https://litter.catbox.moe/4evj2u.jpg';

/**
 * Shared AIRich plus the one builder the LUNA original relied on: a code
 * block with the copy button rendered ABOVE the code instead of below it.
 * Built only from the lib's public addSection()/addCode() — no internals.
 */
class AIRichFull extends AIRich {
  addCodeFull(code) {
    // 1 - The copy button comes first so it shows at the top of the content.
    this.addSection({
      view_model: {
        __typename: 'GenAIAddonActionLayoutViewModel',
        addon_action_type: 'COPY_TO_CLIPBOARD',
        addon_action_alignment: 'END',
        primitives: [{
          __typename: 'GenAIMarkdownTextUXPrimitive',
          text: fill(TEXT.code, { code: code }),
          inline_entities: [],
        }],
      },
    });
    // 2 - Then the full code after it (tokenized by the shared addCode).
    this.addCode('javascript', code);
    return this;
  }
}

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
  // e.g. `.gp2 play` finds `download/play.js`.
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

export default {
  name: 'gp2',
  aliases: ['getplugin2'],
  category: 'owner',
  description: TEXT.description,
  permissions: { owner: true },
  cooldown: 2000,
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const command = 'gp2';
    const botName = brand.name || 'NEXORA MD';
    const files = listPluginFiles();
    const requested = args.join('/').trim();

    let devPp = DEV_PP_FALLBACK;
    try { devPp = await sock.profilePictureUrl(`${OWNER_NUMBER}@s.whatsapp.net`, 'image'); } catch (_) {}

    if (!requested) {
      const card = new AIRichFull(sock)
        .setTitle(fill(TEXT.pluginListCountFiles, { count: files.length }))
        .setFooter(fill(TEXT.botNameDeveloperMoonson, { botName: botName, count: files.length }))
        .addEntity({
          title: fill(TEXT.countPluginsAvailable, { count: files.length }),
          subtitle: fill(TEXT.ownerBotName, { botName: botName }),
          secondary: TEXT.moonsonVerified,
          id: OWNER_NUMBER,
          imageUrl: devPp,
        })
        .addText(fill(TEXT.fullPluginListTotal, { count: files.length, botName: botName }))
        .addTable([
          ['No', 'Plugin Name', 'Category', 'Access'],
          ...tableRows(files),
        ])
        .addSource([[devPp, 'https://github.com/boyde1317-byte/nexoraflex', `Developer @moonson3`]])
        .addSuggest(files.slice(0, 5).map((file) => `${p}${command} ${file.replace(/\.js$/, '')}`))
        .addTip(fill(TEXT.typePrefixCommandPlugin, { prefix: p, command: command, botName: botName }));
      return card.send(m.from, { quoted: m });
    }

    const found = pluginPath(requested);
    if (!found) {
      const card = new AIRichFull(sock)
        .setTitle(TEXT.notFound)
        .setFooter(fill(TEXT.botNameMoonson, { botName: botName }))
        .addEntity({
          title: fill(TEXT.requestedNotFound, { requested: requested }),
          subtitle: TEXT.pluginDoesNotExist,
          secondary: '@moonson3',
          id: OWNER_NUMBER,
          imageUrl: devPp,
        })
        .addText(fill(TEXT.pluginRequestedNotFound, { requested: requested, prefix: p, command: command }))
        .addTable([
          ['No', 'Plugin Name', 'Status'],
          ...files.slice(0, 30).map((file, i) => [String(i + 1), file.replace(/\.js$/, ''), 'OK']),
        ]);
      return card.send(m.from, { quoted: m });
    }

    if (found.ambiguous) {
      const card = new AIRichFull(sock)
        .setTitle(TEXT.multipleMatches)
        .setFooter(fill(TEXT.botNameMoonson, { botName: botName }))
        .addEntity({
          title: fill(TEXT.requestedCountMatches, { requested: requested, count: found.matches.length }),
          subtitle: TEXT.useFullPath,
          secondary: '@moonson3',
          id: OWNER_NUMBER,
          imageUrl: devPp,
        })
        .addText(fill(TEXT.pluginRequestedMatchesCount, { requested: requested, count: found.matches.length }))
        .addTable([
          ['No', 'Plugin Name', 'Status'],
          ...found.matches.map((file, i) => [String(i + 1), file.replace(/\.js$/, ''), 'OK']),
        ])
        .addSuggest(found.matches.map((file) => `${p}${command} ${file.replace(/\.js$/, '')}`));
      return card.send(m.from, { quoted: m });
    }

    try {
      const content = fs.readFileSync(found.target, 'utf8').trim();
      const lines = content.split('\n').length;
      const size = content.length;

      const rfile = new AIRichFull(sock)
        .setTitle(fill(TEXT.pluginRelative, { relative: found.relative }))
        .setFooter(fill(TEXT.botNameMoonsonSize, { botName: botName, size: size }))
        .addEntity({
          title: found.relative,
          subtitle: fill(TEXT.sizeCharsLines, { size: size, lines: lines }),
          secondary: TEXT.developerMoonson,
          id: OWNER_NUMBER,
          imageUrl: devPp,
        })
        .addTable([
          ['Info', 'Detail'],
          ['File Name', found.relative],
          ['Size', `${size} chars`],
          ['Lines', `${lines} lines`],
          ['Developer', '@moonson3'],
          ['Bot', botName],
          ['Status', 'Active'],
        ])
        .addText(TEXT.fullCodeSentNext)
        .addSource([[devPp, 'https://github.com/boyde1317-byte/nexoraflex', `Developer @moonson3`]])
        .addSuggest([`${p}${command} ${found.relative.replace(/\.js$/, '')}`]);

      await rfile.send(m.from, { quoted: m });

      const rcode = new AIRichFull(sock)
        .setTitle(fill(TEXT.codeRelative, { relative: found.relative }))
        .setFooter(fill(TEXT.botNameRelativeSize, { botName: botName, relative: found.relative, size: size }))
        .addCodeFull(content); // full - not truncated

      await rcode.send(m.from, { quoted: m });
    } catch (e) {
      await m.reply.error(fill(TEXT.error, { error: e.message }));
    }
  },
};
