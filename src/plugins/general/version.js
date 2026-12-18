import brand from '../../../config/brand.js';


import { richTableCard} from '../../lib/interactiveKit.js';
import { asciiBuilder } from '../../ui/asciiBuilder.js';
import client from '../../core/client.js';
import { strings, fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: 'Displays current bot, developer, core, and runtime version details.',
  title: 'VERSION INFO',
  footer: '{botName} — Up to date',
  labels: {
    component: 'Component', details: 'Details', botName: 'Bot Name', bot: 'Bot',
    developer: 'Developer', framework: 'Framework', version: 'Version', node: 'Node.js',
    platform: 'Platform', commands: 'Commands', core: 'Core', runtime: 'Runtime',
  },
};

export default {
  name: 'version',
  aliases: ['v', 'ver'],
  category: 'general',
  description: TEXT.description,
  cooldown: 2000,
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    const d = brand.display || {};
    const totalCmds = client.commands?.size ?? 0;

    try {
      await richTableCard(sock, m.from, {
        title: TEXT.title,
        headers: [TEXT.labels.component, TEXT.labels.details],
        rows: [
          [TEXT.labels.botName, d.name || brand.name],
          [TEXT.labels.developer, d.creator || brand.creator],
          [TEXT.labels.framework, d.core || brand.core],
          [TEXT.labels.version, `v${brand.version}`],
          [TEXT.labels.node, process.version],
          [TEXT.labels.platform, process.platform],
          [TEXT.labels.commands, String(totalCmds)],
        ],
        footer: fill(TEXT.footer, { botName: d.name || brand.name }),
      }, { quoted: m });

      return;
    } catch (err) {
      console.warn('[version] Tier 1 failed:', err.message);
    }

    await m.reply.box(TEXT.title, [
      asciiBuilder.statRow(TEXT.labels.bot, d.name || brand.name),
      asciiBuilder.statRow(TEXT.labels.developer, d.creator || brand.creator),
      asciiBuilder.statRow(TEXT.labels.core, `v${brand.version}`),
      asciiBuilder.statRow(TEXT.labels.runtime, `Node.js ${process.version}`),
      asciiBuilder.statRow(TEXT.labels.commands, String(totalCmds)),
    ]);
  }
};
