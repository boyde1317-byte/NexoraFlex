import { mixedCard } from '../../lib/interactiveKit.js';

// Edit text here
const TEXT = {
  description: 'Owner-only test: production mixedCard with one webview + one quick reply.',
  body: '🧪 *WEBVIEW TEST*\n\nProduction mixedCard, two buttons:\none webview, one quick reply, one copy.',
  footer: 'NEXORA MD • webview test',
  repo: '🌐 Repo (webview)',
  ping: '🏓 Ping',
  copy: '📋 Copy Repo',
};

export default {
  name: 'webviewtest',
  aliases: ['testwebview'],
  category: 'owner',
  description: TEXT.description,
  cooldown: 5000,
  permissions: { owner: true },
  execute: async ({ m, sock, prefix }) => {
    const p = prefix || '.';
    return await mixedCard(sock, m.from, {
      text: TEXT.body,
      footer: TEXT.footer,
    }, [
      { kind: 'webview', label: TEXT.repo, title: TEXT.repo, url: 'https://github.com/boyde1317-byte/NexoraFlex' },
      { kind: 'action', label: TEXT.ping, cmd: `${p}ping` },
      { kind: 'copy', label: TEXT.copy, value: 'https://github.com/boyde1317-byte/NexoraFlex' },
    ], { quoted: m });
  },
};
