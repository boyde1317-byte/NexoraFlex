import { actionCardWithAd, selectMenu } from '../../lib/interactiveKit.js';
import { getBrandThumbnail } from '../../lib/cosmetics.js';
import { strings, fill } from '../../../config/strings.js';
import brand from '../../../config/brand.js';

// Edit text here
const TEXT = {
  description: 'Generates a WhatsApp native event card in the chat.',
  intro: '📅 *CREATE EVENT*\n\nFormat: `{prefix}event Title | Description | MinutesFromNow | Link`',
  example: 'Example: {prefix}event Team Meeting | Sprint review | 60 | https://call.whatsapp.com/...',
  templatesButton: '📋 Quick Templates',
  templatesTitle: 'Common Meetings',
  template1Title: '☀️ 30-min Standup',
  template1Desc: 'Daily team standup in 30 min',
  template2Title: '📋 1-hour Sync',
  template2Desc: 'Weekly team sync in 1 hour',
  template3Title: '🌐 Tomorrow Community',
  template3Desc: 'Community call tomorrow',
  usage: 'Formatting error. Usage:\n`{prefix}event Title | Description | MinutesFromNow | MeetingLink`',
  noDescription: 'No description provided',
  created: '✅ *Event created!*\n\n📅 *{name}*\n⏰ Starts in {time}\n🔗 Join: {link}',
  footer: '{botName} • Events',
  createAnother: '📅 Create Another Event',
  copyLink: '📋 Copy Join Link',
  cardTitle: '📅 EVENT CREATED',
  sendAction: 'Sending the event',
};

export default {
  name: 'event',
  aliases: ['createevent', 'meet'],
  category: 'general',
  description: TEXT.description,
  cooldown: 4000,
  execute: async ({ sock, m, args, prefix }) => {
    const p = prefix || '.';
    const input = args.join(' ');
    if (!input || !input.includes('|')) {
      try {
        return await selectMenu(sock, m.from, {
          text: fill(TEXT.intro, { prefix: p }),
          footer: fill(TEXT.example, { prefix: p }),
        }, TEXT.templatesButton, [
          { title: TEXT.templatesTitle, rows: [
            { id: `${p}event Team Standup | Daily standup | 30 | https://call.whatsapp.com/video/ai-studio`,   title: TEXT.template1Title, description: TEXT.template1Desc },
            { id: `${p}event Team Sync | Weekly sync | 60 | https://call.whatsapp.com/video/ai-studio`,        title: TEXT.template2Title, description: TEXT.template2Desc },
            { id: `${p}event Community Call | Community update | 1440 | https://call.whatsapp.com/video/ai-studio`, title: TEXT.template3Title, description: TEXT.template3Desc },
          ]},
        ], [], { quoted: m });
      } catch (_) {}
      return await m.reply.error(fill(TEXT.usage, { prefix: p }));
    }

    const parts         = input.split('|').map(s => s.trim());
    const name          = parts[0];
    const description   = parts[1] || TEXT.noDescription;
    const minutesAhead  = parseInt(parts[2] || '30', 10);
    const joinLink      = parts[3] || 'https://call.whatsapp.com/video/ai-studio';
    const startTimeUnix = Math.floor(Date.now() / 1000) + (minutesAhead * 60);

    try {
      const { baileysBridge } = await import('../../core/baileysBridge.js');
      await baileysBridge.sendEvent(sock, m.from, {
        name,
        description,
        startTime:          startTimeUnix,
        joinLink,
      }, { quoted: m });

      const timeLabel = minutesAhead < 60
        ? `${minutesAhead} minute${minutesAhead !== 1 ? 's' : ''}`
        : `${Math.floor(minutesAhead / 60)}h ${minutesAhead % 60}m`;

      const thumbnailUrl = await getBrandThumbnail();
      await actionCardWithAd(sock, m.from, {
        text: fill(TEXT.created, { name, time: timeLabel, link: joinLink }),
        footer: fill(TEXT.footer, { botName: brand.name }),
      }, [
        { label: TEXT.createAnother, cmd: `${p}event` },
        { label: TEXT.copyLink, cmd: `${p}copylink` },
      ], {
        title: TEXT.cardTitle,
        body:  name,
        thumbnailUrl,
        originalImageUrl: thumbnailUrl,
        renderLargerThumbnail: true,
      }, { quoted: m });

    } catch (err) {
      await m.reply.error(fill(strings.common.failedAction, { action: TEXT.sendAction, error: err.message }));
    }
  }
};
