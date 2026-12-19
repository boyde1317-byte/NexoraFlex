import crypto from 'node:crypto';
import { buildTextMenu } from '../../menu/formatter.js';
import { collectMenuData } from '../../menu/collector.js';
import { ALPHA_FULLTEXT_HEADER_JPEG } from '../../menu/alphaFulltextHeader.js';
import { resolveDisplayIdentity } from '../../lib/identity.js';
import brand from '../../../config/brand.js';
import { nativeButtons as btn } from '../../lib/nativeButtons.js';
import { categoryEmoji } from '../../lib/commandDirectory.js';

// Edit text here
const TEXT = {
  description: 'Shows the complete command list with the crown header.',
  headerAddress: 'Λ',
};

export default {
  name: 'fulltext',
  aliases: ['fulltextlist', 'textlist'],
  category: 'general',
  description: TEXT.description,
  cooldown: 2000,

  execute: async ({ sock, m, args = [] }) => {
    const menuData = collectMenuData(sock, m);
    const identity = await resolveDisplayIdentity(sock, m.sender, m.isGroup ? m.from : null).catch(() => null);
    const rawName = identity?.username || identity?.pushName || menuData.pushName;
    menuData.pushName = rawName && !/^\d+$/.test(rawName) ? rawName : 'friend';
    if (await Promise.resolve(m.isOwner).catch(() => false)) menuData.role = '👑 Owner';
    menuData.botName = 'NEXORA ALPHA';
    menuData.ownerName = 'moonson';
    const p = menuData.prefix || '.';
    const cats = Object.keys(menuData.categories).sort();
    const wanted = (args[0] || '').toLowerCase();
    const cat = cats.find(c => c.toLowerCase() === wanted);
    let text, buttons;
    if (cat) {
      const cmds = menuData.categories[cat];
      text = [
        `┌-------○ 「 ${categoryEmoji(cat)} ${cat.toUpperCase()} (${cmds.length}) 」`,
        ...cmds.map(c => `| \`${p}${c.name}\``),
        '└-------○',
      ].join('\n');
      buttons = [
        btn.singleSelect({
          title: `⚡ ${cat} commands`,
          sections: [{
            title: `${categoryEmoji(cat)} ${cat} (${cmds.length})`,
            rows: cmds.map(c => ({
              id: `${p}${c.name}`,
              title: `${p}${c.name}`,
              description: c.description || '',
            })),
          }],
        }),
        btn.quickReply('⬅️ Back to categories', `${p}fulltext`),
        btn.quickReply('🏠 Back to main menu', `${p}menu`),
      ];
    } else {
      const head = buildTextMenu(menuData).split('┌-------○')[0].trimEnd();
      text = [head, '', '┌-------○ 「 📂 CATEGORIES 」',
        ...cats.map(c => `| ${categoryEmoji(c)} ${c} (${menuData.categories[c].length})`),
        '└-------○', '', 'Tap below to open a category.'].join('\n');
      buttons = [
        btn.singleSelect({
          title: '📂 Open a category',
          sections: [{
            title: 'Categories',
            rows: cats.map(c => ({
              id: `${p}fulltext ${c}`,
              title: `${categoryEmoji(c)} ${c} (${menuData.categories[c].length})`,
              description: menuData.categories[c].slice(0, 4).map(x => x.name).join(', '),
            })),
          }],
        }),
        btn.quickReply('🏠 Menu', `${p}menu`),
      ];
    }
    const jid = m.from || m.key?.remoteJid || m.chat;

    await sock.relayMessage(jid, {
      viewOnceMessage: {
        message: {
          messageContextInfo: {},
          interactiveMessage: {
            header: {
              hasMediaAttachment: true,
              locationMessage: {
                degreesLatitude: 0,
                degreesLongitude: 0,
                name: 'NEXORA ALPHA',
                address: TEXT.headerAddress,
                jpegThumbnail: ALPHA_FULLTEXT_HEADER_JPEG,
              },
            },
            body: { text },
            nativeFlowMessage: { buttons, messageVersion: 1 },
            contextInfo: {
              stanzaId: m.key?.id || crypto.randomBytes(12).toString('hex').toUpperCase(),
              participant: m.sender,
              quotedMessage: { conversation: '.fulltext' },
              mentionedJid: m.sender ? [m.sender] : [],
              forwardingScore: 9,
              isForwarded: true,
            },
          },
        },
      },
    }, {
      additionalNodes: [{
        tag: 'biz',
        attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: '1718667227' },
        content: [
          { tag: 'engagement', attrs: { customer_service_state: 'open', conversation_state: 'open' } },
          {
            tag: 'interactive',
            attrs: { type: 'native_flow', v: '1' },
            content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
          },
        ],
      }],
    });
  },
};
